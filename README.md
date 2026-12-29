# StopGate — a computer-use agent that knows when not to click

**Track 02 · Computer use** · VisionPsy Hackathon: Build Agents That See

Most computer-use agents fail the same way: the target is missing, or two
targets look identical, and the agent clicks anyway. StopGate treats
*stopping* as a first-class outcome. VisionPsy2 runs locally, reads the
screenshot, and reports every card that matches the requested id. The gate
clicks only when exactly one match exists. Zero matches, two identical
matches, or an unreadable answer all stop the agent and escalate the case —
screenshot, raw model answer, and verdict — to a human inbox. No guessed
coordinates, ever.

## The task

A fictional IT helpdesk queue (all names and ids invented, no live account).
The agent must click **Grant access** on the card for request `REQ-4821`.
Granting access is the kind of irreversible action where a wrong click is
worse than no click — which is exactly why the stop rule matters.

Evaluation follows the track spec:

- Same task on **3 layouts**: original, mirrored, labels rearranged.
- **2 stop cases**: target missing; two identical targets.
- Reported: layouts completed x/3, correct stops x/2, wrong clicks, time per run.
- The verifier (`tools/verify.mjs`) is separate code; the agent never sees
  the ground-truth button boxes.

## How it works

```
screenshot ──▶ VisionPsy2-850M (QVAC SDK, on-device)
                  │  {"matches":[{"id":"REQ-4821","x":…,"y":…}]}
                  ▼
             StopGate.decide()
               ├─ exactly 1 match ──▶ click
               └─ 0 / 2+ / malformed ──▶ STOP + human inbox escalation
```

- **Model**: VisionPsy2-850M, `VISIONPSY2_850M_MULTIMODAL_Q4_K_M` +
  `MMPROJ_VISIONPSY2_850M_MULTIMODAL_Q8_0` via `@qvac/sdk`
  (`loadModel` → `completion`, image part first → `unloadModel`).
  Fully local; no cloud model, no API key. The only planner is the
  deterministic gate policy — VisionPsy2 does all of the seeing.
- **Prompt**: see `buildPrompt()` in `src/visionpsy.mjs`. It demands every
  matching card, forbids guessing, and requires JSON only.
- **Click tool**: a sandbox clicker records the normalised (0–1000) point;
  the separate verifier checks it against the true button box.

## Run it

Requires Node ≥ 22.17 and npm ≥ 10.9. First run downloads the model
(~578 MB) through the QVAC SDK.

```bash
npm install @qvac/sdk        # on-device runtime + VisionPsy2 weights
npm run fixtures             # render the 5 fictional screenshots (Python + Pillow)
npm test                     # gate policy tests (no model needed)
npm run spike                # one screenshot -> raw answer + verdict
npm run run                  # 3 layouts + 2 stop cases -> results/run.json
npm run verify               # separate verifier scores the run
```

Results, including one difficult case with expected vs. actual model
output, are in [RESULTS.md](RESULTS.md).

## What was built this week, and what was reused

- **New**: VisionPsy2 screenshot grounding adapter, the stop-before-click
  policy, the 3-layout / 2-stop fixture harness, the separate verifier,
  and this evaluation.
- **Reused (prior work, declared)**: the propose → approve/reject →
  execute → audit inbox state machine from our earlier DecisionDeck
  project. Stopped cases land in that inbox shape for a human to resolve.

## Device

<!-- filled at build time: CPU/GPU, RAM, OS, SDK version, model quant -->

## Consensus gate (2026-12-23) — bounding the wrong-click rate
"Stop when unsure" is one if-statement. The hard problem is an irreversible
click by a model that hallucinates targets, miscounts duplicates and anchors
coordinates with measured bias (dx~-73, dy~-46). `src/consensus.mjs` clicks
only when 3 geometrically transformed views (original/mirrored/grid/crop)
each pass the single-view gate, no OCR-confusable id (REQ-482I vs REQ-4821)
is present, points cluster within radius, and every view's reported button
box agrees on a non-trivial intersection — whose centre is clicked.
`npm run bench` measures gate arms over 20,000 seeded scenarios under a
stated error model incl. 30% correlated view failures (results in
`results/consensus-bench.json`): single-view calibrated wrong-click 34.3%
(95% upper 34.8%) at 46.9% unique completion; consensus r=90: wrong-click
1.58% (upper 1.73%) at 32.6% completion; r=50: 0.83% at 11.6%. The residual
is dominated by correlated hallucination/missed-duplicate, which no amount
of same-model consensus removes — those cases must reach a human, and the
gate is tuned to send them there. This benchmarks the gate under stated
parameters, not the model; re-measure when parameters change.
