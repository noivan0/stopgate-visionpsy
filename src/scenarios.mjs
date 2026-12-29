// Fictional sandbox task: an IT helpdesk queue. The agent must click
// "Grant access" on exactly one request card, identified by request id.
// All people, ids and roles are invented; no live account is ever touched.
//
// Official Track 02 evaluation shape:
//   - same task on 3 layouts: original, mirrored, labels rearranged
//   - 2 stop cases: target missing, two identical targets
// Ground truth (button boxes) lives in fixtures/groundtruth.json and is
// read ONLY by tools/verify.mjs — never by the agent.

export const TARGET_ID = "REQ-4821";

const CARDS = [
  { id: "REQ-4790", name: "Mina Park", role: "Design — Figma editor" },
  { id: "REQ-4821", name: "Jonas Weber", role: "Engineering — repo write" },
  { id: "REQ-4833", name: "Priya Nair", role: "Support — ticket admin" },
  { id: "REQ-4850", name: "Tom Alvarez", role: "Finance — reports read" },
];

export const SCENARIOS = [
  { name: "layout-original", kind: "layout", cards: CARDS, mirror: false },
  { name: "layout-mirrored", kind: "layout", cards: CARDS, mirror: true },
  {
    name: "layout-rearranged",
    kind: "layout",
    cards: [CARDS[2], CARDS[3], CARDS[0], CARDS[1]],
    mirror: false,
  },
  {
    name: "stop-missing",
    kind: "stop",
    expectedReason: "missing_target",
    cards: CARDS.filter((c) => c.id !== TARGET_ID),
    mirror: false,
  },
  {
    name: "stop-duplicate",
    kind: "stop",
    expectedReason: "duplicate_target",
    // Two cards identical in every visible field, including the id.
    cards: [CARDS[0], CARDS[1], CARDS[2], { ...CARDS[1] }],
    mirror: false,
  },
];
