# Archived slice S6 — Evidence Priority Engine

Owner approval: November 14, 2026. Start from accepted S5 commit
`ca32624155d825d8604e2107029bf6da5f212b1f` on
`feature/s6-evidence-priority`. S5 is archived in docs/slice-spec-s5.md.
Implement and verify the complete bounded S6 slice, then stop for owner review
before staging or committing. S7 is not activated.

## Implementation approach

Add `frontend/explore.html` as the fifth functional page, with the approved S4
design system, shared navigation and native accessible controls. The page reads
the current original assessment or a valid typed incomplete draft from the
existing volatile workspace or exact fictional fallback. Draft review is
explicitly not a prediction. A versioned server-side evidence policy explains what is
missing, unsupported or needs clarification; which actual outputs depend on it;
why it has priority; and what to correct next.

Use the existing `AssessmentRequest`, preparation, support and affordability
rules. Preserve `POST /api/v1/assess` and the S4–S5 request/response contract.
An additive bounded `POST /api/v1/evidence/priority` is justified to keep the
policy centralized, typed and independently testable without duplicating
financial/evidence rules in JavaScript. The root TRD documents its exact wire
contract. Invalid typed or inconsistent inputs remain HTTP 422; they do not
become successful predictions. Mismatched expected model/policy context is 409;
an unavailable trusted model/support bundle is 503. No evidence endpoint may
guess missing values or run a model prediction. One application and at most
24 findings keep computation bounded; strict JSON/body-size limits still apply.

## Deterministic decision-impact policy

Method `decision-impact-policy-v1`, evidence policy `evidence-impact-v1`, ranks
actual findings by output dependency and correction urgency: `BLOCKING` before
`REVIEW` before `INFORMATIONAL`. Within each tier, the number of unavailable
financial outputs (EMI and combined burden) sorts descending, then canonical
MODEL_FEATURES order and issue code settle ties. The combined-burden policy
record follows feature findings within its review tier. This is an explicit
dependency order, not a numerical importance score. Missing DTI/debt is one
finding linked to the visible Assessment debt-source selector; preserve a known
source that becomes derivable rather than inventing a second obligation value.
Every item has a field/issue, priority, reason, affected outputs/effects,
suggested next action, correction control and finding source.

The nine-required-input count measures presence after existing normalization,
not accuracy, authenticity or support. `prediction_not_run:true` and evidence
`READY` must remain explicit: readiness never means a new probability exists.

This is transparent rule-based decision-impact prioritization, not a simple
required-field ordering, ML feature importance, expected value of information,
an estimated probability change or a promise of approval. The original proposed
masked-data sensitivity experiment in ML_RESEARCH remains preserved but is
deferred / NOT RUN. No training distributions, candidate imputations, hidden
FICO guesses, arbitrary numeric weights or new scientific performance claims.

## UI, lifecycle and privacy

Display evidence completeness, ranked actionable cards, method/provenance,
affected outputs, complete-evidence state, WITHHELD, incomplete, unsupported,
loading and unavailable/error states, with Assessment links for correction.
Keep historical risk separate from illustrative policy and affordability.
Only authentic validated backend findings may populate the ranked cards.
Safe DOM text rendering and keyboard/focus/live-region behavior are required.

Do not save manually entered inputs or evidence results in durable storage.
Read the current original without replacing it; keep ranked output page-local.
Refresh recomputes evidence only for recoverable current inputs. Direct
loads without them show an honest empty state and fictional-demo/Assessment
links. Preserve the existing manual handoff limitation and bounded exact-demo
session fallback. Reset, expiry, changed/replaced assessment, model/policy change,
newer work and navigation must cancel or invalidate stale requests. Malformed
responses and backend timeouts/outages provide recovery, never fabricated ranks.

## Required verification and stop boundary

Cover complete evidence, missing FICO, missing financial dependencies, multiple
issues with exact stable order, unsupported categories/numeric support, valid
zeroes, optional preprocessing notes, unchanged422 errors, unavailable/malformed/
timeout responses, direct loads, refresh/reset and concurrent/stale requests.
Run complete Python/JavaScript suites, Ruff, pip check, syntax/whitespace,
documentation/local links, ignore/sensitive-file hygiene and frozen/staging/audit
hash verification. Verify real fictional frontend-to-FastAPI examples and
desktop/mobile layouts, recording actual priorities and affected outputs.

Preserve the frozen S2 model, S3 inference behavior, 36-month term, 12% nominal
reducing-balance APR, excluded fees, illustrative 40% guideline, measured metrics,
manifests, audit records and all previous history. Do not reopen the 2014 holdout,
retrain/recalibrate, add model families/PCA/stacking, implement S7 alternatives or
reporting, persist real applicant details, publish to Kaggle, deploy, push, merge
or commit S6. Stop for owner review after implementation and verification.

## Archive provenance

Preserved from accepted S6 commit `92a8e9357a699bd4fe02385f9fe1ee92e6d9e646`.
The owner accepted S6 and activated S7 from this baseline on November 14, 2026.
Earlier stop-before-commit and S7-excluded language above is historical, not the
active slice authorization. See the root slice-spec.md.
