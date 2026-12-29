# Demo video storyboard — StopGate (≤2:00, English captions)

Real execution only, raw model answers on screen, fictional data labelled.

| Time | Scene | Proof shown |
|---|---|---|
| 0:00–0:15 | Problem: helpdesk queue, wrong "Grant access" click (fictional) | Cost of clicking anyway |
| 0:15–0:35 | Original layout: VisionPsy2 local run, raw JSON overlay, correct click | Grounding, on-device |
| 0:35–0:55 | Mirrored + rearranged layouts, same task | Coordinates follow layout, not fixed |
| 0:55–1:20 | Stop 1: target missing → matches [] → STOP, inbox escalation | Zero clicks |
| 1:20–1:45 | Stop 2 (difficult case): identical duplicates → STOP | Duplicate counting |
| 1:45–2:00 | Results table + consensus bench (wrong-click 34.3%→1.58%, 20k scenarios) + reproduce command | Measured, falsifiable |

Capture: screen-record `npm run run` + `npm run verify`; no generated imagery.
Upload: public YouTube, link in DoraHacks build. Target shoot 2027-01-15.
