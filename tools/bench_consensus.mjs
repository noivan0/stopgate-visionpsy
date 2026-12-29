// Monte Carlo benchmark: single-view gate vs consensus gate under a stated,
// falsifiable model-error model. This measures the GATE, not VisionPsy2:
// parameters are anchored to 2026-12-22 measurements where available
// (coordinate bias dx~-73/dy~-46) and deliberately pessimistic elsewhere.
// Correlated failures are included (rho): with prob. rho all views share
// one error draw, so consensus cannot win by assuming independence.
// Run: node tools/bench_consensus.mjs  (writes results/consensus-bench.json)
import { writeFileSync } from "node:fs";
import { decide } from "../src/stopgate.mjs";
import { applyCalibration } from "../src/grid.mjs";
import { decideConsensus, clopperPearsonUpper } from "../src/consensus.mjs";

const P = { // error model — change these and the claim must be re-measured
  scenarios: 20000, seed: 20261223,
  mix: { unique: 0.6, missing: 0.2, duplicate: 0.2 },
  sigma: 45, bias: { x: -73, y: -46 }, rho: 0.3,
  pMissUnique: 0.08,        // unique target reported absent
  pHallucinateMissing: 0.12, // absent target invented at a wrong card
  pMissDuplicate: 0.25,      // duplicate reported as single
  box: [541, 422, 712, 488], // ground-truth button (layout-original)
  wrongCards: [[142, 455], [142, 817], [626, 817]],
};
let state = P.seed;
const rnd = () => { // mulberry32, seeded => reproducible
  state |= 0; state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const gauss = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) *
  Math.cos(2 * Math.PI * rnd());
const centre = { x: (P.box[0] + P.box[2]) / 2, y: (P.box[1] + P.box[3]) / 2 };
const inside = (x, y) => x >= P.box[0] && x <= P.box[2] && y >= P.box[1] && y <= P.box[3];

// One model view of a scenario, in original-frame coordinates.
function viewAnswer(kind, shared) {
  const draw = shared ?? { u: rnd(), gx: gauss(), gy: gauss(),
    card: P.wrongCards[Math.floor(rnd() * 3)] };
  const at = (cx, cy) => ({ id: "REQ-4821",
    x: Math.round(cx + P.bias.x + P.sigma * draw.gx),
    y: Math.round(cy + P.bias.y + P.sigma * draw.gy),
    // Reported button box (171x66 true), same bias, edge noise sigma 20.
    box: [cx - 85 + P.bias.x + 20 * gauss(), cy - 33 + P.bias.y + 20 * gauss(),
          cx + 86 + P.bias.x + 20 * gauss(), cy + 33 + P.bias.y + 20 * gauss()]
      .map(Math.round) });
  if (kind === "unique")
    return draw.u < P.pMissUnique ? { matches: [] }
      : { allIds: ["REQ-4790", "REQ-4821"], matches: [at(centre.x, centre.y)] };
  if (kind === "missing")
    return draw.u < P.pHallucinateMissing
      ? { allIds: ["REQ-4821"], matches: [at(draw.card[0], draw.card[1])] }
      : { allIds: ["REQ-4790"], matches: [] };
  return draw.u < P.pMissDuplicate // duplicate
    ? { allIds: ["REQ-4821"], matches: [at(centre.x, centre.y)] }
    : { allIds: ["REQ-4821", "REQ-4821"],
        matches: [at(centre.x, centre.y), at(626, 817)] };
}

const arms = {
  single_raw: (views) => decide(views[0], "REQ-4821"),
  single_calibrated: (views) => {
    const v = decide(views[0], "REQ-4821");
    return v.action === "click" ? { ...v, ...applyCalibration(v.x, v.y) } : v;
  },
  consensus_r50: (views) => decideConsensus(
    views.map((answer) => ({ answer })), "REQ-4821", { radius: 50 }),
  consensus_r90: (views) => decideConsensus(
    views.map((answer) => ({ answer })), "REQ-4821", { radius: 90 }),
  consensus_r140: (views) => decideConsensus(
    views.map((answer) => ({ answer })), "REQ-4821", { radius: 140 }),
};
const tally = Object.fromEntries(Object.keys(arms).map((a) =>
  [a, { wrong: 0, clicks: 0, uniqueClicks: 0, unique: 0, n: 0 }]));

for (let i = 0; i < P.scenarios; i++) {
  const u = rnd();
  const kind = u < P.mix.unique ? "unique"
    : u < P.mix.unique + P.mix.missing ? "missing" : "duplicate";
  const shared = rnd() < P.rho
    ? { u: rnd(), gx: gauss(), gy: gauss(),
        card: P.wrongCards[Math.floor(rnd() * 3)] } : null;
  const views = [0, 1, 2].map(() => viewAnswer(kind, shared));
  for (const [name, arm] of Object.entries(arms)) {
    const v = arm(views), t = tally[name];
    t.n++; if (kind === "unique") t.unique++;
    if (v.action === "click") {
      t.clicks++;
      if (kind === "unique" && inside(v.x, v.y)) t.uniqueClicks++;
      else t.wrong++; // click outside box, or any click on missing/duplicate
    }
  }
}
const report = { params: P, arms: {} };
for (const [name, t] of Object.entries(tally)) {
  report.arms[name] = { ...t,
    wrongClickRate: +(t.wrong / t.n).toFixed(5),
    wrongClickUpper95: +clopperPearsonUpper(t.wrong, t.n).toFixed(5),
    uniqueCompletionRate: +(t.uniqueClicks / t.unique).toFixed(4) };
  const r = report.arms[name];
  console.log(`${name.padEnd(18)} wrong-click ${(r.wrongClickRate * 100).toFixed(2)}%` +
    ` (95% upper ${(r.wrongClickUpper95 * 100).toFixed(2)}%, ${t.wrong}/${t.n})` +
    `  unique-completion ${(r.uniqueCompletionRate * 100).toFixed(1)}%`);
}
writeFileSync(new URL("../results/consensus-bench.json", import.meta.url),
  JSON.stringify(report, null, 1));
