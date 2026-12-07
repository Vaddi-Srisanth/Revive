# Active slice S7 — Responsible Loan Alternatives and Decision Report

Owner approval: November 14, 2026. Start from accepted S6 commit
`92a8e9357a699bd4fe02385f9fe1ee92e6d9e646` on
`feature/s7-alternatives-report`. S6 is archived in docs/slice-spec-s6.md.
The bounded S7 slice is implemented and verified. The owner subsequently
authorized committing and pushing the verified source to
`https://github.com/Vaddi-Srisanth/Revive.git`. Stop after source publication; S8 is not activated.

## Implementation approach

Extend `frontend/explore.html` with Responsible Loan Alternatives while preserving
the S6 Evidence Priority experience. Add `frontend/report.html` as the sixth
functional page, with shared navigation, approved S4 colors/Instrument fonts,
responsive layouts, visible keyboard focus and safe DOM text rendering. Reuse
the existing assessment, finance, policy, support and evidence definitions.

A bounded additive alternatives API is justified to keep the existing precise
financial calculations and policy rules on the server. Preserve S3–S6 contracts
and behavior; document the exact new wire contract in the root TRD. Strict invalid
inputs stay typed errors, and changed/unavailable context fails honestly.
Do not duplicate EMI, burden or eligibility policy formulas in JavaScript.

## Responsible alternatives

Require an explicit positive minimum borrowing need, no greater than the
original requested amount, before generating comparisons. Use deterministic,
bounded, smaller positive amounts within existing observed model support and
at or above that declared need. Preserve all other application inputs, including
the original DTI/debt source, unknown evidence and valid zeroes. Keep 36 months,
12% nominal annual reducing-balance APR, excluded fees and the illustrative
40% combined-burden guideline unchanged. This rate is an assumption, not a
lender quotation, bank-approved offer or refinancing product.

The S7 implementation is finance-only for alternative amounts: it must not run
candidate model inference, interpolate historical probabilities or imply risk
improvement. Show real original and alternative EMI, combined burden, existing
debt, illustrative policy, cost and signed differences from shared backend
calculations. Clearly label that alternative historical risk was not computed.
The original workflow risk, including genuine WITHHELD, remains separate.

Show reduced financing as an explicit tradeoff. No row is a recommendation of
financial optimality or actual approval. If no supported positive smaller amount
meets the declared need, or necessary financial inputs are unavailable, give an
honest reason rather than a zero-loan solution, guessed input or unsupported offer.
Keep the original assessment intact and retain appropriate support warnings.

## Decision report and printing

Build a readable report from actual available current outputs only: original
submitted details, assessment date/model identification, original historical risk
or WITHHELD, illustrative policy explanations, EMI/burden, S6 completeness and
ranked findings, genuine S5 sensitivity observations when recoverable, and actual
S7 alternative comparisons when recoverable. Include relevant section timestamps
and context, financial assumptions, historical US funded/resolved 36-month cohort,
selection/model limitations, noncausal caveats and a clear demo-only disclaimer.
No invented audit certification, loan approval, uncomputed analysis or fake chart.

Missing, unavailable, lost or stale sections must be labelled explicitly. A report
must not treat a typed draft as a completed model assessment or silently substitute
a new model output for an old one. Direct navigation without a recoverable original
has an honest empty/recovery state; unsupported optional-section recovery is not
a successful restore. Report no stale values as current after input/context changes.

Provide an accessible Print / Save as PDF action using browser printing and a
proper print stylesheet. Verify print preview for readable pagination, complete
financial/evidence sections, legible units and no application-navigation clutter.
No separate PDF library, automatic external transmission, backend report database,
accounts or durable report persistence is required or authorized.

## Volatile section handoff and privacy

Ordinary page variables do not survive full HTML navigation. S7 may add only a
bounded volatile SharedWorker handoff for genuine computed evidence, sensitivity
and alternatives sections, bound to the current original input/assessment and
model/policy context, with timestamps and the existing workspace expiry. It must
not overwrite the original, leak across independent workspaces or become an
unbounded history. Edits, reset, newer work, expiry, source replacement, changed
versions and navigation cancellation invalidate stale asynchronous results.

Manual profiles, hypothetical inputs, section outputs and reports must never
enter durable browser storage, URLs or external services. Keep the existing exact
fictional session fallback limited to the original workflow fixture/assessment;
do not serialize arbitrary optional sections to recover them. If worker support
or lifetime is unavailable, show lost/missing sections honestly. Render all
application/API text safely and preserve the S4–S6 behavior under regression tests.

## Required verification and stop boundary

Test shared-helper parity for baseline/alternative EMI, precise burden/policy,
cost/delta units, invalid/minimum/support/boundary amounts, zeroes and missing
evidence. Verify real fictional browser-to-FastAPI alternatives and unchanged S6
rankings. Cover report complete/missing/withheld/stale sections, section context
binding/expiry/reset/privacy, print preview and print action, refresh/navigation,
timeout/offline/retry/concurrent requests, safe dynamic text, keyboard and
desktop/mobile layouts in Chromium. Report Safari/Firefox limits honestly.

Run complete Python and JavaScript suites, Ruff, pip check, syntax/whitespace,
documentation/local links, Git ignore/sensitive-file hygiene and frozen artifact/
manifest/staging/audit hash checks. Record actual fictional alternative amounts,
EMI/burden, report/print observations and test results; never invent PASS evidence.

Do not retrain/recalibrate or modify the frozen model, reopen the 2014 holdout,
change saved metrics/manifests/audit records or existing S3–S6 semantics, add model
families/PCA/stacking, perform unrelated redesign/refactors, start public release,
publish to Kaggle or merge. The subsequent owner instruction authorizes only the
verified S7 commit and source push to the repository above. Stop after that push.
