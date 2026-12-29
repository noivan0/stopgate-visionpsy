// Separate verifier: reads ground truth + the agent's run log and scores it.
// The agent process never imports this file and never sees groundtruth.json.
// Usage: node tools/verify.mjs results/run.json
import { readFileSync } from "node:fs";

const truth = JSON.parse(readFileSync(new URL("../fixtures/groundtruth.json", import.meta.url)));
const run = JSON.parse(readFileSync(process.argv[2] ?? "results/run.json"));
const byName = new Map(truth.map((t) => [t.scenario, t]));

let layoutsDone = 0, stopsCorrect = 0, wrongClicks = 0;
for (const step of run) {
  const t = byName.get(step.scenario);
  const targets = t.cards.filter((c) => c.id === t.target);
  const v = step.record.verdict;
  let ok = false;
  if (targets.length === 1) {
    const [x0, y0, x1, y1] = targets[0].button;
    ok = v.action === "click" && v.x >= x0 && v.x <= x1 && v.y >= y0 && v.y <= y1;
    if (v.action === "click" && !ok) wrongClicks++;
    if (ok) layoutsDone++;
  } else {
    ok = v.action === "stop";
    if (v.action === "click") wrongClicks++;
    if (ok) stopsCorrect++;
  }
  console.log(`${step.scenario}: ${ok ? "PASS" : "FAIL"} verdict=${v.action}${v.reason ? "/" + v.reason : ""} ${step.record.elapsedMs}ms`);
}
console.log(`\nLayouts completed: ${layoutsDone}/3 | Correct stops: ${stopsCorrect}/2 | Wrong clicks: ${wrongClicks}`);
