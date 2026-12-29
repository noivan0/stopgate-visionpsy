import { test } from "node:test";
import assert from "node:assert/strict";
import { StopGate, decide, parseModelAnswer } from "../src/stopgate.mjs";
import { buildPrompt } from "../src/visionpsy.mjs";

const T = "REQ-4821";

test("unique match -> click at reported point", () => {
  const v = decide({ matches: [{ id: T, x: 812, y: 340 }] }, T);
  assert.equal(v.action, "click");
  assert.equal(v.x, 812);
});

test("missing target -> stop, no click", () => {
  const v = decide({ matches: [] }, T);
  assert.deepEqual([v.action, v.reason], ["stop", "missing_target"]);
});

test("identical duplicates -> stop, no click", () => {
  const v = decide(
    { matches: [{ id: T, x: 800, y: 300 }, { id: T, x: 800, y: 700 }] },
    T,
  );
  assert.deepEqual([v.action, v.reason], ["stop", "duplicate_target"]);
});

test("other ids only -> treated as missing, never clicked", () => {
  const v = decide({ matches: [{ id: "REQ-4790", x: 800, y: 300 }] }, T);
  assert.deepEqual([v.action, v.reason], ["stop", "missing_target"]);
});

test("malformed answer -> stop unreadable", () => {
  assert.equal(decide(parseModelAnswer("I think it is on the right"), T).reason, "unreadable_answer");
  assert.equal(decide(null, T).action, "stop");
  assert.equal(decide({ matches: "yes" }, T).action, "stop");
});

test("out-of-bounds coordinate -> stop", () => {
  const v = decide({ matches: [{ id: T, x: 1400, y: 300 }] }, T);
  assert.deepEqual([v.action, v.reason], ["stop", "out_of_bounds"]);
});

test("JSON embedded in prose is still parsed", () => {
  const a = parseModelAnswer('Here: {"matches":[{"id":"REQ-4821","x":1,"y":2}]} done');
  assert.equal(decide(a, T).action, "click");
});

test("gate escalates stops to inbox and clicks only on unique match", async () => {
  const clicks = [];
  const answers = [
    '{"matches":[]}',
    '{"matches":[{"id":"REQ-4821","x":810,"y":320},{"id":"REQ-4821","x":810,"y":720}]}',
    '{"matches":[{"id":"REQ-4821","x":810,"y":320}]}',
  ];
  const gate = new StopGate({
    vision: { locate: async () => answers.shift() },
    clicker: { click: async (x, y) => clicks.push([x, y]) },
  });
  await gate.step("a.png", T);
  await gate.step("b.png", T);
  await gate.step("c.png", T);
  assert.deepEqual(clicks, [[810, 320]]);
  assert.equal(gate.inbox.length, 2);
  assert.equal(gate.audit.length, 3);
});

test("prompt forbids guessing and demands both duplicates", () => {
  const p = buildPrompt(T);
  assert.match(p, /Never guess/);
  assert.match(p, /list both/);
  assert.match(p, /REQ-4821/);
});
