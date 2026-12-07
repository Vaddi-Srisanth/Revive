# Archived slice S5 — Decision Stability Lab

Owner approval: November 13, 2026. Start from accepted S4 commit
`95d93dc27c7b6e488b242710f8f66db595bc35fd` on
`feature/s5-decision-stability`. S4 is archived in docs/slice-spec-s4.md.
Implement and verify S5; stop for owner review before staging or committing.

## Implementation approach

Build `frontend/stability.html` in the approved S4 design system with shared
navigation, CSS tokens, Instrument fonts and accessible native controls. Reuse
`POST /api/v1/assess` for one user-selected hypothetical scenario per comparison.
The existing API already validates and calculates these cases; a new batch
route has no necessary technical advantage for this single-scenario UI. Keep
S3 source, schema and behavior unchanged. This owner-approved approach
supersedes the earlier planned `/stability` batch contract for S5.

Read the latest original assessment from the existing volatile workspace or
exact-fictional fallback. Keep its input/response snapshot immutable. Scenario
controls/results remain page-local and never replace or serialize the baseline.
A direct load without a recoverable baseline shows an honest empty state. When
manual handoff is unsupported, explain the privacy limitation and link back to
Assessment; the labeled fictional demo remains available through its existing
bounded fallback. Refresh resets hypothetical controls/results to the baseline.

## Financial rules

- Default: keep the baseline API's qualifying existing monthly debt fixed.
  When annual income changes, send that debt and `dti:null`; FastAPI derives
  model DTI. Proposed EMI is never included in model DTI.
- Explicit DTI mode: changing hypothetical existing DTI changes the assumed
  existing obligations. Send entered DTI and scenario income with
  `existing_monthly_debt_usd:null`; FastAPI derives replacement debt. Never add
  this hypothetical debt to the original obligations.
- Preserve the exact original request for zero changes and original DTI/debt
  for loan-only changes, including S3's accepted consistency tolerance. Never
  silently canonicalize an unchanged baseline into a different model input.
- Keep term 36 months, nominal illustrative APR 12%, fees excluded and the
  illustrative 40% burden guideline unchanged. EMI/burden/policy/risk are actual
  API outputs. Request construction and display-only input accounting/deltas
  may use deterministic arithmetic, never a frontend risk or EMI formula.
- Change only loan amount, annual income, DTI and its accounting debt source;
  preserve the other model features, including unknown values, exactly.

## Required behavior and verification

Show baseline/scenario outcomes and effective input provenance, signed monetary
changes and percentage-point risk/burden changes. Null or withheld outputs remain
unavailable, never zero. Show evidence/support warnings and noncausal historical
US-cohort limitations. Visualizations start at zero and have text equivalents;
no risk bands, fabricated explanations or guaranteed approval language.

Invalidate results and abort superseded work on edits/reset/navigation; guard
every asynchronous completion, model change, expired or replaced baseline.
Use existing bounded requests and server validation. Verify unavailable/422/
WITHHELD/timeout, reset, concurrent work, direct loads, desktop/mobile, keyboard,
safe rendering, privacy, financial invariants and genuine frozen-model parity.
Run complete Python/JavaScript tests, Ruff, pip check, links, Git hygiene and
frozen/staging hash checks. Record fictional inputs and actual measured outputs
outside private datasets and in status.md as appropriate.

Do not implement S6/S7, new model families, PCA/stacking, retraining, recalibration,
2014 holdout access, model/artifact/metric edits, public deployment, Kaggle
publication, push, merge or an S5 commit. No new persistent applicant storage.

## Archive provenance

Preserved from accepted S5 commit `ca32624155d825d8604e2107029bf6da5f212b1f`.
The owner accepted its implementation and bounded product-quality audit before
activating S6 on November 14, 2026. Earlier stop-before-commit language above is
historical; it is not the active slice authorization. See the root slice-spec.md.
