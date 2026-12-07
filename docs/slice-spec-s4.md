# Archived S4 — Three-page local browser frontend

Owner approval: November 13, 2026. S3.5A closeout accepted at
`291592b7b560116838ecf3e22e25a65a9fac8f51`; work on `feature/s4-frontend`.
The owner accepted S4 implementation and functional verification and approved
its local commit after final checks on November 13, 2026. Complete S4 closeout
only; stop after committing and await review. S5 is not active.

## Approved scope

- Build `frontend/index.html`, `assessment.html` and `results.html` using HTML,
  shared CSS tokens, vanilla JavaScript, accessible responsive navigation and
  the warm editorial design in `docs/s4-design.md`.
- Read the unchanged S3 health/metadata endpoints; submit the exact 11-feature
  request plus 36-month term and existing affordability inputs to `/api/v1/assess`.
- Preserve unknown versus zero, show genuine historical risk separately from
  illustrative eligibility/affordability, and handle 422, WITHHELD, loading,
  unavailable backend, direct-load empty and stale-response states.
- Use a minimal loopback same-origin static server/proxy restricted to frontend
  files and the three existing S3 business endpoints. No backend behavior changes.
- Keep manually entered inputs/results volatile across pages. Optional tab-session
  storage is limited to the exact labeled fictional demo, bounded by expiry and
  reset/edit/version invalidation. Do not put applicant data in URLs.
- Add meaningful JS/frontend and local-proxy tests; verify a fictional browser
  assessment with the trusted frozen model, desktop/mobile layout and keyboard use.

## Verification and stop boundary

Run the full existing Python suite, Ruff, pip check, frontend tests, local
browser/API parity, whitespace and sensitive-file checks. Record actual outcomes
in status.md and report exact changed files, UX limitations and design deviations.
After all checks pass, inspect the exact staged list and diff, then commit only
the reviewed S4 files with:

`feat: build REVIVE multi-page JavaScript frontend`

Stop after committing and await owner review.

Do not modify S2 methodology, frozen model/artifacts/manifests/metrics/audits or S3
inference contracts. Do not retrain, recalibrate, reopen the 2014 holdout, implement
S5–S7, publish to Kaggle, deploy publicly, push or merge.


Archived on November 13, 2026 after the owner accepted S4 commit
`95d93dc27c7b6e488b242710f8f66db595bc35fd`. The instructions above record the
completed slice; the current root slice specification controls new work.
