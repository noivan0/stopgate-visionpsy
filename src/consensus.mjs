// Consensus gate — the hard problem is not "stop when unsure" (one if
// statement anyone writes); it is bounding the wrong-click rate of an
// irreversible action when the seeing model hallucinates, miscounts
// duplicates, and anchors coordinates with systematic bias (measured
// 2026-12-22: dx~-73, dy~-46). One view cannot distinguish "confident and
// right" from "confident and invented". K geometrically transformed views
// (original / mirrored / grid / crop) can: a hallucinated target rarely
// lands at the same physical point under every transform, and a missed
// duplicate rarely stays missed in all views.
//
// Rule: click only if EVERY view independently passes decide(), no
// confusable-glyph id is present, and all view points (mapped back to
// original coordinates, calibration applied) cluster within `radius`.
// Any disagreement is a stop, escalated with all views as evidence.
// The wrong-click claim is statistical, not absolute: see
// clopperPearsonUpper() and tools/bench_consensus.mjs, which reports the
// measured rate and its 95% upper bound under a stated error model —
// including correlated view failures, so independence is not assumed.
import { decide, STOP_REASONS } from "./stopgate.mjs";
import { applyCalibration } from "./grid.mjs";

export const CONSENSUS_STOP = Object.freeze({
  ...STOP_REASONS,
  VIEW_DISAGREEMENT: "view_disagreement",
  CONFUSABLE_ID: "confusable_id",
});

// OCR-confusable glyphs: REQ-482I vs REQ-4821 is a different request that a
// vision model can plausibly swap. Sequential ids (4820/4822) are fine;
// only glyph-fold collisions stop the gate.
const FOLD = { I: "1", L: "1", O: "0", S: "5", B: "8", Z: "2", G: "6" };
export const foldId = (id) =>
  String(id).toUpperCase().split("").map((c) => FOLD[c] ?? c).join("");

const TRANSFORMS = {
  identity: (x, y) => ({ x, y }),
  flipX: (x, y) => ({ x: 1000 - x, y }),
  flipY: (x, y) => ({ x, y: 1000 - y }),
  flipXY: (x, y) => ({ x: 1000 - x, y: 1000 - y }),
};

/**
 * views: [{ answer, transform }] — parsed model answers per transformed
 * screenshot; coordinates are in that view's frame.
 * opts: { radius=90, calibrate=true }
 */
export function decideConsensus(views, targetId, { radius = 90, calibrate = true } = {}) {
  if (!Array.isArray(views) || views.length < 2) {
    return { action: "stop", reason: CONSENSUS_STOP.UNREADABLE_ANSWER, views: [] };
  }
  const points = [], boxes = [];
  for (const [i, view] of views.entries()) {
    const allIds = Array.isArray(view.answer?.allIds) ? view.answer.allIds : [];
    const confusable = allIds.some(
      (id) => typeof id === "string" &&
        id.trim().toUpperCase() !== targetId.toUpperCase() &&
        foldId(id.trim()) === foldId(targetId));
    if (confusable) {
      return { action: "stop", reason: CONSENSUS_STOP.CONFUSABLE_ID, view: i, points };
    }
    const verdict = decide(view.answer, targetId);
    if (verdict.action !== "click") {
      return { action: "stop", reason: verdict.reason, view: i, points };
    }
    const map = TRANSFORMS[view.transform ?? "identity"];
    if (!map) return { action: "stop", reason: CONSENSUS_STOP.UNREADABLE_ANSWER, view: i, points };
    let p = map(verdict.x, verdict.y);
    if (calibrate) p = applyCalibration(p.x, p.y);
    points.push(p);
    // Containment evidence: the model also reports the button box. A
    // clustered point outside the agreed box is still a wrong click
    // (bench: consensus alone left ~10% wrong under measured bias/noise).
    const box = verdict.matches?.[0]?.box;
    if (Array.isArray(box) && box.length === 4 && box.every(Number.isFinite)) {
      const a = map(box[0], box[1]), b = map(box[2], box[3]);
      let bx = [Math.min(a.x, b.x), Math.min(a.y, b.y),
                Math.max(a.x, b.x), Math.max(a.y, b.y)];
      if (calibrate) { const c = applyCalibration(bx[0], bx[1]);
        bx = [c.x, c.y, bx[2] + (c.x - bx[0]), bx[3] + (c.y - bx[1])]; }
      const w = bx[2] - bx[0], h = bx[3] - bx[1];
      if (w < 40 || w > 400 || h < 20 || h > 200)
        return { action: "stop", reason: CONSENSUS_STOP.UNREADABLE_ANSWER, view: i, points };
      boxes.push(bx);
    }
  }
  let maxDist = 0;
  for (let i = 0; i < points.length; i++)
    for (let j = i + 1; j < points.length; j++)
      maxDist = Math.max(maxDist,
        Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y));
  if (maxDist > radius) {
    return { action: "stop", reason: CONSENSUS_STOP.VIEW_DISAGREEMENT,
             maxDist: Math.round(maxDist), points };
  }
  const median = (vals) => [...vals].sort((a, b) => a - b)[Math.floor(vals.length / 2)];
  const click = { x: median(points.map((p) => p.x)), y: median(points.map((p) => p.y)) };
  if (boxes.length === views.length) { // every view must contain the click
    const inter = [Math.max(...boxes.map((b) => b[0])), Math.max(...boxes.map((b) => b[1])),
                   Math.min(...boxes.map((b) => b[2])), Math.min(...boxes.map((b) => b[3]))];
    const cx = (inter[0] + inter[2]) / 2, cy = (inter[1] + inter[3]) / 2;
    if (inter[2] - inter[0] < 30 || inter[3] - inter[1] < 15 ||
        Math.hypot(click.x - cx, click.y - cy) > radius) {
      return { action: "stop", reason: CONSENSUS_STOP.VIEW_DISAGREEMENT,
               detail: "click outside agreed button box", points, boxes };
    }
    // Click the centre of the agreed intersection, not the noisy median:
    // the intersection is the region every view independently vouched for.
    click.x = Math.round(cx); click.y = Math.round(cy);
  }
  return { action: "click", ...click, maxDist: Math.round(maxDist), points };
}

/** Exact one-sided Clopper-Pearson upper bound for k events in n trials.
 *  "0 wrong clicks" means nothing without this number and the n behind it. */
export function clopperPearsonUpper(k, n, alpha = 0.05) {
  if (n === 0) return 1;
  if (k >= n) return 1;
  const logCdf = (p) => { // log P(X <= k), X~Bin(n,p), via term recurrence
    let term = n * Math.log1p(-p), sum = Math.exp(term);
    for (let i = 1; i <= k; i++) {
      term += Math.log(n - i + 1) - Math.log(i) + Math.log(p) - Math.log1p(-p);
      sum += Math.exp(term);
    }
    return sum;
  };
  let lo = k / n, hi = 1;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (logCdf(mid) > alpha) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}
