// Full evaluation run: 3 layouts + 2 stop cases, screenshots only.
// Writes results/run.json (raw model answers, verdicts, timings).
// Score it afterwards with the separate verifier: npm run verify
import { writeFileSync, mkdirSync } from "node:fs";
import { StopGate } from "./stopgate.mjs";
import { createVisionPsy } from "./visionpsy.mjs";
import { SCENARIOS, TARGET_ID } from "./scenarios.mjs";

const vision = await createVisionPsy({
  onProgress: (p) => process.stderr.write(`\rdownloading model ${p.percentage.toFixed(0)}%`),
});
const clicked = [];
const gate = new StopGate({
  vision,
  clicker: { click: async (x, y) => clicked.push([x, y]) },
});

const run = [];
for (const s of SCENARIOS) {
  const record = await gate.step(`fixtures/${s.name}.png`, TARGET_ID);
  console.log(s.name, record.verdict.action, record.verdict.reason ?? "", `${record.elapsedMs}ms`);
  run.push({ scenario: s.name, record });
}
await vision.close();
mkdirSync("results", { recursive: true });
writeFileSync("results/run.json", JSON.stringify(run, null, 2));
console.log("wrote results/run.json — now run: npm run verify");
