// Two-stage coordinate refinement: grid-overlay prompt, then crop re-query.
// Baseline measured 2026-12-22: plain prompt (768x480) -> (300,200), truth
// button centre (626,455), error 414/1000. The model reads ids correctly;
// absolute coordinates are the bottleneck, so give it labelled reference
// lines to read against, then zoom into its first estimate and ask again.
// Grid labels are GLOBAL normalised coordinates in both stages, so stage-2
// answers need no remapping (mapCropPoint covers unlabelled local answers).

export function gridPrompt(targetId, stage) {
  return [
    `This screenshot has a labelled grid overlay. Vertical lines are labelled`,
    `x=0,100,...,1000 left to right; horizontal lines y=0,100,...,1000 top to bottom.`,
    stage === 2
      ? `This is a zoomed crop of part of the screen; grid labels still show the ORIGINAL full-screen coordinates.`
      : `Use the grid labels as your coordinate reference.`,
    `Step 1: list EVERY card id visible, in reading order, in allIds. Step 2: find every card whose request id is exactly ${targetId}.`,
    `For each, report the centre of its green "Grant access" button,`,
    `estimating x and y between the nearest labelled grid lines.`,
    `If no card has that id, return an empty matches list. If two, list both. Never guess.`,
    `Reply with JSON only: {"allIds":["REQ-0000"],"matches":[{"id":"${targetId}","x":0,"y":0}],"note":"state the grid cell you used"}`,
  ].join("\n");
}

/** Crop window (normalised 0-1000) around a stage-1 estimate, clamped. */
export function cropBounds(x, y, half = 260) {
  const clamp = (v) => Math.max(0, Math.min(1000, Math.round(v)));
  let x0 = clamp(x - half), x1 = clamp(x + half);
  let y0 = clamp(y - half), y1 = clamp(y + half);
  // Keep window width when clamped at an edge.
  if (x1 - x0 < half * 2) { if (x0 === 0) x1 = clamp(half * 2); else x0 = clamp(1000 - half * 2); }
  if (y1 - y0 < half * 2) { if (y0 === 0) y1 = clamp(half * 2); else y0 = clamp(1000 - half * 2); }
  return { x0, y0, x1, y1 };
}

/** Map a point given in crop-local 0-1000 coords back to global coords. */
export function mapCropPoint(bounds, lx, ly) {
  return {
    x: Math.round(bounds.x0 + (lx / 1000) * (bounds.x1 - bounds.x0)),
    y: Math.round(bounds.y0 + (ly / 1000) * (bounds.y1 - bounds.y0)),
  };
}

export function centreError(x, y, box) {
  const cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2;
  return { cx, cy, dx: x - cx, dy: y - cy,
           dist: Math.round(Math.hypot(x - cx, y - cy)),
           inside: x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3] };
}

// Measured systematic bias, grid stage-1, 2026-12-22 (n=4 click answers):
// dx -76,-126,-62,-27 (mean -73); dy -55,-55,-55,-18 (mean -46). Model
// anchors left/up of button centre. Conservative correction +60/+45 puts
// 4/4 measured answers inside the button box (uncorrected 1/4). HYPOTHESIS
// until validated on unseen layouts; do not wire into the click path yet.
export const CALIBRATION = Object.freeze({ dx: 60, dy: 45 });
export function applyCalibration(x, y, cal = CALIBRATION) {
  const clamp = (v) => Math.max(0, Math.min(1000, v));
  return { x: clamp(x + cal.dx), y: clamp(y + cal.dy) };
}
