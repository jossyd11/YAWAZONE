# SPEC 9: Repair loop and release pipeline (requirements)

Source: `.kiro/steering/opengame-jam.md`, SPEC 9.

R1. THE SYSTEM SHALL run `opengame check . --build` and, for every finding, show its fault and certainty and apply the repair loop: game and certain, apply the smallest fix and run `verify`; game and heuristic, read the evidence first; platform, do not edit working code and follow `retry`; unknown, wait.
R2. WHEN a finding is not one that was already read and accepted, THE SYSTEM SHALL fail until it is logged in `docs/OG_FINDINGS.md` and fixed or accepted with a reason.
R3. THE SYSTEM SHALL give retry advice for exit 5 and `fault: platform`, and for `upload_restarted`, `deploy_day_limited` and `upload_expired` follow `next` or retry with a fresh idempotency key.
R4. THE SYSTEM SHALL catch `case-mismatch`, `static_build_required`, `missing-import`, `bare-import` and `ice-server` before OpenGame does.
R5. WHEN `opengame.json` is saved, a hook SHALL run `opengame check`.
R6. WHEN an asset is added, a hook SHALL lint its file name (and the references to it) and check its size budget.
R7. BEFORE `opengame deploy`, `publish` or `submit`, a hook SHALL run the forbidden-content scan, `opengame check . --build` and a size and file-count report, block on any failure, and require the owner's confirmation when all pass.
R8. THE SYSTEM SHALL write the size and file-count report against the platform limits to `docs/DEPLOY_REPORT.md`.
R9. THE SYSTEM SHALL document the release steps and where the owner's approval is needed (`docs/RELEASE.md`).
R10. THE SYSTEM SHALL NOT deploy, publish, log in or change the account in this spec.
