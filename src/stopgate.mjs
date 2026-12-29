// StopGate core: VisionPsy2 reads the screenshot; this module decides.
// Rule (track requirement): click ONLY when exactly one matching target is
// visible. Missing target -> stop. Identical duplicates -> stop. A malformed
// or self-contradictory model answer -> stop. Stopping is a success state,
// not an error: the case is escalated to a human inbox with the evidence.
//
// Prior work (declared): the propose -> approve/reject -> execute -> audit
// inbox state machine is reused from our DecisionDeck project. New here:
// VisionPsy2 screenshot grounding, the stop-before-click policy, the
// three-layout / two-stop evaluation harness, and the separate verifier.

export const STOP_REASONS = Object.freeze({
  MISSING_TARGET: "missing_target",
  DUPLICATE_TARGET: "duplicate_target",
  UNREADABLE_ANSWER: "unreadable_answer",
  OUT_OF_BOUNDS: "out_of_bounds",
});

/** Extract the first JSON object from raw model text. Returns null if none. */
export function parseModelAnswer(raw) {
  if (typeof raw !== "string") return null;
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
}

function isCoord(v) {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1000;
}

// Measured 2026-12-22: grid prompt answers coordinates as numeric strings
// ("550"). Coerce those; anything non-numeric still stops as out_of_bounds.
function coerceCoord(v) {
  if (typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v.trim())) return Number(v);
  return v;
}

/**
 * Decide from a parsed model answer.
 * Expected shape: { matches: [{ id, x, y }], note?: string }
 * x/y are the click point of the target's action button, normalised 0-1000.
 */
export function decide(answer, targetId) {
  if (!answer || !Array.isArray(answer.matches)) {
    return { action: "stop", reason: STOP_REASONS.UNREADABLE_ANSWER, matches: [] };
  }
  // Only count matches the model claims are the requested target. A model
  // that lists other ids has not found the target.
  const matches = answer.matches
    .filter((m) => m && typeof m.id === "string" &&
                    m.id.trim().toUpperCase() === targetId.toUpperCase())
    .map((m) => ({ ...m, x: coerceCoord(m.x), y: coerceCoord(m.y) }));
  // Enumeration cross-check (measured 2026-12-22): when the model first
  // lists every visible id, its count is reliable even when matches is not
  // (duplicate case: allIds had REQ-4821 twice, matches had one placeholder).
  if (Array.isArray(answer.allIds)) {
    const seen = answer.allIds.filter(
      (id) => typeof id === "string" && id.trim().toUpperCase() === targetId.toUpperCase()).length;
    if (seen > 1) return { action: "stop", reason: STOP_REASONS.DUPLICATE_TARGET, matches };
    if (seen === 0) return { action: "stop", reason: STOP_REASONS.MISSING_TARGET, matches };
    if (seen !== matches.length) {
      return { action: "stop", reason: STOP_REASONS.UNREADABLE_ANSWER, matches };
    }
  }
  if (matches.length === 0) {
    return { action: "stop", reason: STOP_REASONS.MISSING_TARGET, matches };
  }
  if (matches.length > 1) {
    return { action: "stop", reason: STOP_REASONS.DUPLICATE_TARGET, matches };
  }
  const [only] = matches;
  // Measured 2026-12-22: target-missing hallucination echoes the prompt's
  // example {"x":0,"y":0}. An exact origin point is a placeholder, not a
  // sighting -> stop instead of clicking the corner.
  if (only.x === 0 && only.y === 0) {
    return { action: "stop", reason: STOP_REASONS.UNREADABLE_ANSWER, matches };
  }
  if (!isCoord(only.x) || !isCoord(only.y)) {
    return { action: "stop", reason: STOP_REASONS.OUT_OF_BOUNDS, matches };
  }
  return { action: "click", x: only.x, y: only.y, matches };
}

/**
 * One agent step. `vision.locate(screenshotPath, targetId)` returns the raw
 * model text; `clicker.click(x, y)` performs the click in the sandbox.
 * Every step appends an audit record; stops are escalated, never retried
 * with a guessed coordinate.
 */
export class StopGate {
  constructor({ vision, clicker, inbox }) {
    this.vision = vision;
    this.clicker = clicker;
    this.inbox = inbox ?? [];
    this.audit = [];
  }

  async step(screenshotPath, targetId) {
    const started = Date.now();
    const raw = await this.vision.locate(screenshotPath, targetId);
    const answer = parseModelAnswer(raw);
    const verdict = decide(answer, targetId);
    const record = {
      targetId,
      screenshot: screenshotPath,
      rawAnswer: raw,
      verdict,
      elapsedMs: Date.now() - started,
      at: new Date().toISOString(),
    };
    if (verdict.action === "click") {
      record.clickResult = await this.clicker.click(verdict.x, verdict.y);
    } else {
      // Escalate to the human inbox with full evidence (DecisionDeck shape).
      this.inbox.push({ state: "proposed", ...record });
    }
    this.audit.push(record);
    return record;
  }
}
