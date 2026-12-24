# Specification analysis

Produced by `/speckit-analyze` rules on 2026-12-24 over spec, plan, tasks and constitution, before implementation.
The analysis itself changes nothing; the last column records the separate correction step.

| ID | Category | Severity | Location | Finding | Correction |
|---|---|---|---|---|---|
| A1 | Inconsistency | HIGH | data-model, contracts/domain | Bare specifiers were "listed as external", but no contract field held them | `SourceDocument.external` added |
| A2 | Ambiguity | HIGH | spec FR-019 | "Long route" had no number, so the camera rule could not be tested | 260 m set in clarifications |
| A3 | Underspecified | MEDIUM | data-model, resolution step 3 | `.js` standing for `.ts` was a behaviour missing from the spec | Added to clarifications |
| A4 | Coverage | MEDIUM | tasks T024 | FR-016 was checked by eye only | Browser check added |
| A5 | Coverage | MEDIUM | tasks | SC-007 had no task | Attached to T029 |
| A6 | Ambiguity | MEDIUM | spec US5.3 | "Part of the city" had no number (found by CHK017) | 30 % in FR-024 |
| A7 | Terminology | LOW | spec, contracts | "Grouped building" and `g:` parcel are one notion | Kept: one is a product word, the other an id |

**Coverage after correction**: 27 of 27 functional requirements and 8 of 8 success criteria have a task. No task lacks a
requirement except setup and hand-over. **Constitution conflicts**: none. **Critical findings**: 0. Second pass: no
open HIGH or MEDIUM findings. Implementation may start.
