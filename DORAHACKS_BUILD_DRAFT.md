# DoraHacks Build draft — StopGate (submit target 2027-01-16)

- Name: StopGate — a computer-use agent that knows when not to click
- Track: 02 · Computer use · Tags: AI, Computer Use, On-device
- Repo: https://github.com/noivan0/stopgate-visionpsy (public at submission)
- Video: TBD public YouTube ≤2:00 (storyboard: VIDEO_STORYBOARD.md)

## Description
Anyone delegating screen work to an agent — support, operations, IT
helpdesks — where one wrong click costs more than stopping and asking.

VisionPsy2-850M runs locally via QVAC SDK, reads a fictional helpdesk
screenshot, reports every card matching REQ-4821 with its button centre.
A deterministic gate clicks only on exactly one match; missing target,
identical duplicates, or unreadable answers stop with zero clicks and
escalate evidence to a human inbox.

Depth: a 3-view consensus gate (transformed views, OCR-confusable id
block, cluster + box-intersection agreement) bounds wrong clicks.
20,000 seeded scenarios: single-view 34.3% wrong-click → consensus
1.58% (95% upper 1.73%), residual = correlated hallucination, routed
to humans. Tests 24/24. Separate verifier; agent never sees ground truth.

Reused (declared): DecisionDeck inbox state machine. New: grounding
adapter, stop policy, consensus gate, harness, verifier.
