import { test } from "node:test";
import assert from "node:assert/strict";
import { decideConsensus, clopperPearsonUpper, foldId } from "../src/consensus.mjs";

const T = "REQ-4821";
// Views in original frame; calibration shifts +60/+45, so report points
// 60/45 left/up of the intended click (626,455), boxes likewise.
const view = (x = 566, y = 410, extra = {}) => ({ answer: {
  allIds: ["REQ-4790", T],
  matches: [{ id: T, x, y, box: [481, 377, 652, 443] }], ...extra } });

test("three agreeing views click the agreed box centre", () => {
  const v = decideConsensus([view(), view(575, 418), view(558, 402)], T);
  assert.equal(v.action, "click");
  assert.ok(Math.abs(v.x - 626) < 5 && Math.abs(v.y - 455) < 5, JSON.stringify(v));
});

test("mirrored view is mapped back before agreement", () => {
  const mirrored = { transform: "flipX", answer: { allIds: [T],
    matches: [{ id: T, x: 1000 - 566, y: 410, box: [348, 377, 519, 443] }] } };
  assert.equal(decideConsensus([view(), mirrored, view()], T).action, "click");
});

test("one dissenting view (missing/duplicate) stops everything", () => {
  const missing = { answer: { allIds: ["REQ-4790"], matches: [] } };
  assert.equal(decideConsensus([view(), missing, view()], T).reason, "missing_target");
  const dup = { answer: { allIds: [T, T], matches: [
    { id: T, x: 566, y: 410 }, { id: T, x: 566, y: 770 }] } };
  assert.equal(decideConsensus([view(), view(), dup], T).reason, "duplicate_target");
});

test("scattered points stop as view disagreement", () => {
  const v = decideConsensus([view(300, 410), view(566, 410), view(800, 410)], T);
  assert.deepEqual([v.action, v.reason], ["stop", "view_disagreement"]);
});

test("confusable-glyph id stops; sequential id does not", () => {
  assert.equal(foldId("REQ-482I"), foldId(T));
  const conf = view(); conf.answer.allIds = ["REQ-482I", T];
  assert.equal(decideConsensus([view(), conf, view()], T).reason, "confusable_id");
  const seq = view(); seq.answer.allIds = ["REQ-4820", T, "REQ-4822"];
  assert.equal(decideConsensus([seq, view(), view()], T).action, "click");
});

test("single view is never enough for an irreversible click", () => {
  assert.equal(decideConsensus([view()], T).action, "stop");
});

test("Clopper-Pearson: 0 wrong in n still has a nonzero upper bound", () => {
  assert.ok(Math.abs(clopperPearsonUpper(0, 100) - 0.0295) < 0.001);
  assert.ok(Math.abs(clopperPearsonUpper(0, 20000) - 0.00015) < 0.00005);
  assert.ok(clopperPearsonUpper(5, 100) > 0.05);
});
