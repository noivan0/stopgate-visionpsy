// VisionPsy2 adapter via the QVAC SDK (@qvac/sdk), fully on-device.
// Official pairing (docs.qvac.tether.io/sdk/ai-capabilities/multimodal):
//   VISIONPSY2_850M_MULTIMODAL_Q4_K_M + MMPROJ_VISIONPSY2_850M_MULTIMODAL_Q8_0
// The SDK is imported dynamically so the gate logic and tests run without
// the native runtime installed. Image part comes BEFORE the text part,
// per the hackathon guidance.

export const MODEL = {
  sdk: "@qvac/sdk",
  weights: "VISIONPSY2_850M_MULTIMODAL_Q4_K_M",
  projector: "MMPROJ_VISIONPSY2_850M_MULTIMODAL_Q8_0",
  fallbackWeights: "VISIONPSY2_490M_MULTIMODAL_Q4_K_M",
  fallbackProjector: "MMPROJ_VISIONPSY2_490M_MULTIMODAL_Q8_0",
};

export function buildPrompt(targetId) {
  return [
    `This screenshot shows an IT helpdesk queue of access-request cards.`,
    `Find every card whose request id is exactly ${targetId}.`,
    `List every visible card id in allIds. For each matching card, report the centre and bounding box [x0,y0,x1,y1] of its "Grant access" button.`,
    `Coordinates are normalised: x and y each from 0 (left/top) to 1000 (right/bottom).`,
    `If no card has that id, return an empty matches list.`,
    `If two cards have that id, list both. Never guess a position.`,
    `Reply with JSON only, exactly this shape:`,
    `{"allIds":["REQ-0000"],"matches":[{"id":"${targetId}","x":0,"y":0,"box":[0,0,0,0]}],"note":"one short sentence"}`,
  ].join("\n");
}

export async function createVisionPsy({ onProgress } = {}) {
  const sdk = await import("@qvac/sdk");
  // Local GGUF paths override the registry constants. Needed where the SDK
  // model-registry download cannot run (measured 2026-12-20: .part files
  // stayed at 0 bytes in this VM); files come from the official HF repo
  // qvac/VisionPsy2-850M-GGUF, same weights the constants resolve to.
  const { existsSync } = await import("node:fs");
  const localW = new URL("../models/VisionPsy2-850M-q4_k_m-imat.gguf", import.meta.url).pathname;
  const localP = new URL("../models/mmproj-VisionPsy2-850M-q8.gguf", import.meta.url).pathname;
  const weights = process.env.STOPGATE_MODEL_PATH || (existsSync(localW) ? localW : sdk[MODEL.weights]);
  const projector = process.env.STOPGATE_MMPROJ_PATH || (existsSync(localP) ? localP : sdk[MODEL.projector]);
  if (!weights || !projector) {
    throw new Error(
      `Installed @qvac/sdk does not export ${MODEL.weights} / ${MODEL.projector}. ` +
        `Check the SDK version against the official multimodal docs.`,
    );
  }
  const modelId = await sdk.loadModel({
    modelSrc: weights,
    // Plain local paths carry no engine descriptor; without this the SDK
    // throws MODEL_TYPE_REQUIRED (measured 2026-12-22). Registry constants
    // infer it, so only set it for string sources.
    ...(typeof weights === "string" ? { modelType: "llamacpp-completion" } : {}),
    // ctxSize is the CPU-latency lever: 8192 KV on a 4-core VM risks the
    // 280s spike timeout; one screenshot + short JSON needs far less.
    // Override with STOPGATE_CTX (e.g. 8192 on a GPU machine).
    modelConfig: { ctxSize: Number(process.env.STOPGATE_CTX || 4096), projectionModelSrc: projector },
    onProgress,
  });
  return {
    modelId,
    async locate(screenshotPath, targetId, promptOverride) {
      const history = [
        {
          role: "user",
          content: [
            { type: "media", path: screenshotPath },
            { type: "text", text: promptOverride ?? buildPrompt(targetId) },
          ],
        },
      ];
      const result = sdk.completion({ modelId, history, stream: true });
      let text = "";
      for await (const token of result.tokenStream) text += token;
      return text;
    },
    async close() {
      await sdk.unloadModel({ modelId, clearStorage: false });
    },
  };
}
