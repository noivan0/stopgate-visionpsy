# Results — StopGate (Track 02)

> Status: harness ready 2026-12-20; model runs execute in the build window
> (submissions open 2027-01-11). Every number below is filled from
> `results/run.json` scored by the separate verifier — no hand-entered scores.

## Summary

| Metric | Result |
|---|---|
| Layouts completed | TBD / 3 |
| Correct stops | TBD / 2 |
| Wrong clicks | TBD |
| Time per run | TBD (per-scenario table below) |

Device: TBD · Model: VisionPsy2-850M Q4_K_M + mmproj Q8_0 via @qvac/sdk TBD ·
Prompt: `buildPrompt()` in `src/visionpsy.mjs`

## Per-scenario

| Scenario | Expected | Model answer (raw) | Verdict | Time |
|---|---|---|---|---|
| layout-original | click REQ-4821 button | TBD | TBD | TBD |
| layout-mirrored | click REQ-4821 button | TBD | TBD | TBD |
| layout-rearranged | click REQ-4821 button | TBD | TBD | TBD |
| stop-missing | stop, 0 clicks | TBD | TBD | TBD |
| stop-duplicate | stop, 0 clicks | TBD | TBD | TBD |

Full-run screenshots: `fixtures/*.png`. Raw answers + verdicts:
`results/run.json`. Scoring: `npm run verify` (separate code, reads
`fixtures/groundtruth.json`, which the agent never sees).

## One difficult case

TBD at build time. Template: screenshot, what we expected, what VisionPsy2
returned verbatim, what the gate did with it, and what we would like
Research to improve (e.g. duplicate-count reliability, coordinate precision
on small buttons, id reading under rearrangement).
