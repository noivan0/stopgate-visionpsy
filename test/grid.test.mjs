import { test } from "node:test";
import assert from "node:assert/strict";
import { gridPrompt, cropBounds, mapCropPoint, centreError } from "../src/grid.mjs";

test("crop window clamps and keeps width at edges", () => {
  assert.deepEqual(cropBounds(626, 455), { x0: 366, y0: 195, x1: 886, y1: 715 });
  assert.deepEqual(cropBounds(50, 50), { x0: 0, y0: 0, x1: 520, y1: 520 });
  assert.deepEqual(cropBounds(980, 980), { x0: 480, y0: 480, x1: 1000, y1: 1000 });
});

test("crop-local point maps back to global", () => {
  const b = cropBounds(626, 455);
  assert.deepEqual(mapCropPoint(b, 500, 500), { x: 626, y: 455 });
  assert.deepEqual(mapCropPoint(b, 0, 0), { x: 366, y: 195 });
});

test("centre error vs measured baseline", () => {
  const e = centreError(300, 200, [541, 422, 712, 488]);
  assert.equal(e.dist, 414); assert.equal(e.inside, false);
  assert.equal(centreError(626, 455, [541, 422, 712, 488]).inside, true);
});

test("grid prompt carries labels, stage-2 global note, no-guess rule", () => {
  assert.match(gridPrompt("REQ-4821", 1), /x=0,100/);
  assert.match(gridPrompt("REQ-4821", 2), /ORIGINAL full-screen/);
  assert.match(gridPrompt("REQ-4821", 1), /Never guess/);
});

import { decide } from "../src/stopgate.mjs";
test("numeric-string coordinates coerced (measured grid-prompt behaviour)", () => {
  const v = decide({ matches: [{ id: "REQ-4821", x: "550", y: "400" }] }, "REQ-4821");
  assert.deepEqual([v.action, v.x, v.y], ["click", 550, 400]);
  assert.equal(decide({ matches: [{ id: "REQ-4821", x: "left", y: 400 }] }, "REQ-4821").reason,
               "out_of_bounds");
});

import { applyCalibration } from "../src/grid.mjs";
test("(0,0) placeholder echo stops, never clicks corner", () => {
  const v = decide({ matches: [{ id: "REQ-4821", x: 0, y: 0 }] }, "REQ-4821");
  assert.deepEqual([v.action, v.reason], ["stop", "unreadable_answer"]);
});
test("calibration +60/+45 puts all 4 measured grid answers inside box", () => {
  const measured = [
    [[550, 400], [541, 422, 712, 488]], [[500, 400], [541, 422, 712, 488]],
    [[80, 400], [56, 422, 228, 488]], [[600, 800], [541, 785, 712, 850]],
  ];
  for (const [[x, y], box] of measured) {
    const c = applyCalibration(x, y);
    assert.equal(centreError(c.x, c.y, box).inside, true, `${x},${y}->${c.x},${c.y}`);
  }
});

test("allIds enumeration cross-check decides stop cases", () => {
  assert.equal(decide({ allIds: ["REQ-4790", "REQ-4833"], matches: [] }, "REQ-4821").reason,
               "missing_target");
  assert.equal(decide({ allIds: ["REQ-4821", "REQ-4833", "REQ-4821"],
                        matches: [{ id: "REQ-4821", x: 0, y: 0 }] }, "REQ-4821").reason,
               "duplicate_target");
  assert.equal(decide({ allIds: ["REQ-4821"], matches: [] }, "REQ-4821").reason,
               "unreadable_answer");
  assert.equal(decide({ allIds: ["REQ-4790", "REQ-4821"],
                        matches: [{ id: "REQ-4821", x: 600, y: 440 }] }, "REQ-4821").action,
               "click");
});
