# SPEC 10: QA, submission and sponsor tracks (requirements)

Q1. THE SYSTEM SHALL have a test matrix in `docs/QA_REPORT.md` covering browsers, window sizes, modes (guest, `?og-dev-player=signed-in`, offline, hosted preview), features (leaderboards, career XP, OG portrait, radio, invite round trip, seeds), controls, and a re-check of the jam rules, stating for each line whether it was run and what it showed.
Q2. WHERE a check cannot be run here (other browsers, the hosted service, a GPU), THE SYSTEM SHALL say so and give the owner a way to do it.
Q3. THE SYSTEM SHALL load and resize correctly at the five window sizes OpenGame uses.
Q4. THE SYSTEM SHALL provide game page copy, credits, a demo plan and a publish checklist in `docs/SUBMISSION.md`, with the one genre track and the sponsor tracks left to the owner's decision with a recommendation.
Q5. THE SYSTEM SHALL NOT deploy, publish, submit or sign in without the owner's yes.
Q6. THE SYSTEM SHALL confirm the published status after publishing (a command and a page check), and state the two-entry limit and the 18 December 11:59 pm PT deadline.
