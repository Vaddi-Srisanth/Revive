# REVIVE — Implementation Plan: Verified Vertical Slices

**Document ID:** REVIVE-PLAN-001 | **Version:** 1.0 | **Date:** 2026-11-11  
**Approach:** contract-first, tested vertical slices; four-person parallel work only after shared interfaces are agreed.  
**Status:** S0–S8 accepted through local commit `68979427f12d96189f8e894b8e326def08057633`. Owner-approved academic cleanup is active on `codex/academic-cleanup`; stop after local verification before commit, push, merge, publication or deployment. Isolated S9 research remains preserved; the abandoned runtime-switch draft is not a current product requirement. No live HTTPS or Kaggle publication is claimed. Cross-references: [PRD.md](PRD.md), [TRD.md](TRD.md), [ML_RESEARCH.md](ML_RESEARCH.md), [APP_FLOW.md](APP_FLOW.md), [AGENTS.md](AGENTS.md), [TESTING.md](TESTING.md), [slice-spec.md](slice-spec.md), [status.md](status.md).

## 0. Work protocol and nonnegotiables

**Definition of a vertical slice:** a small feature passing through the **real applicable layers** (data/model or formula → backend → frontend or test client → tests → documentation) with observable behaviour. Early research slices may be CLI+artifact+tests with no UI: do not invent empty UI or database layers for symmetry. Do not start the next slice until the previous slice's exit evidence has been recorded in `status.md`.

**Operating model:**
1. Before changes, read `AGENTS.md`, `status.md`, active `slice-spec.md`, then relevant canonical doc.
2. Agent posts a short edit plan: files touched, external dependencies, acceptance tests and assumptions; human approves risky scope changes.
3. Work on a feature branch named `slice-N-short-task`; add code and meaningful tests together.
4. Run checks and capture actual output; no invented green tests or metrics.
5. Integration owner reviews diff/API contract, merges and updates `status.md` with results and next slice.
6. Freeze `slice-spec.md` for one slice at a time. Every slice must have a negative scope list.

**Critical path:** `S0 → S1 → S2 → S3 → S3.5A → S4 → S5 → S6 → S7 → S8`. S3.5A closes documentation and private-package preparation; a published Kaggle URL is a separate faculty submission gate, not an S4 prerequisite. Parallel backend/frontend scaffolding is fine only once S0 contract is frozen; the release must still pass ordered gates. `S9` is optional, never a launch blocker.

## 1. Slice register and dependencies

| Slice | Deliverable | Required owner(s) | Dependency | Exit evidence |
|---|---|---|---|---|
| S0 | Repo, schema/spec freeze, CI skeleton, synthetic fixtures | Integration + backend + ML | None | Importable contract, schema tests, CI baseline |
| S1 | Cohort raw audit, quality exclusions, leakage report | ML + reviewer | S0 | `data_audit.json`, counts, anomaly report, hashes |
| S2 | Trained, compared, calibrated artifact and model card | ML | S1 | Manifest/artifact, validation & untouched test report |
| S3 | Real FastAPI `/assess`, `/health`, `/metadata`, policy + EMI | Backend + ML | S2 | Postman and TestClient passing with true model |
| S3.5A | Academic handoff, private Kaggle package preparation, hosting plan | Integration + ML | S3 | Reviewed documentation, private-package checks and unchanged S3 verification; publication deferred |
| S4 | Three-page browser frontend and local API connectivity | Frontend + integration | S3.5A | Local fictional browser-to-FastAPI E2E proof and tests; public deployment separately approved |
| S5 | Decision Stability | Backend + frontend | S4 | Scenarios recalc real model + accounting invariants |
| S6 | Evidence Priority | Backend + frontend + integration | S5 | Exact deterministic impact-policy tests, real fictional API/UI examples and honest method/affected-output explanations |
| S7 | Finance-only alternatives + printable decision report | Backend + frontend | S6 | Supported smaller amounts meeting stated need, shared finance/policy parity, genuine report sections and verified print preview |
| S8 | Local production readiness, release audit and HOD demonstration; approved public release is a later gate | All | S7 | Verified local package/runbook/demo and explicit build/host/browser limits; public URLs only after separate approval/external checks |
| S9 research + academic cleanup | Isolated experimental comparison, clear source organization and one local entry point | Integration + backend/frontend + ML | Approved S8 local commit | Preserved scientific results, genuine local integration, full regression/privacy/hash checks and code walkthrough |

### Why the plan is sequenced this way

Without a valid calibrated model and manifest, a polished UI would risk hardcoded predictions. Without a stable `/assess` contract, three feature teams will write inconsistent definitions of income, DTI and term. Without a real baseline assessment, Stability/Evidence/Alternatives cannot honestly claim to be integrated. The plan intentionally puts **science before showmanship**, while allowing the team to scaffold UI with clearly marked synthetic fixed contract fixtures in tests (never false E2E claims).

## 2. S0 — Project setup and contract checkpoint (completed slice definition)

**Goal:** establish shared API vocabulary and reproducible development before manipulating 1.3M outcome labels. **Inputs:** planning pack, professor's teaching example, audited CSV reports. **Implementation changes:** create repository tree, `.gitignore`, `.env.example`, `README.md`, `backend/app/schemas.py`, package initialisation, `backend/app/loan_affordability.py` tests, CI skeleton, `data/samples/applicant_a.json` containing **fictional** values. Basic Pydantic models compile; no actual `/predict` or scored user interface yet.

**Runtime:** Python 3.13.3. **Decisions to verify:** package lock choice; whether `term_months` must equal 36 at risk stage; schema supports `null` evidence; DTI and monthly debt relationship; API namespace `/api/v1`; output enums; 12% monthly amortisation. In `ML_RESEARCH.md`, confirm how selected 11 fields map to Pydantic types and features; avoid importing a model in schema tests.

**Test gate:** `pytest` passes schema and EMI tests with source-controlled expected numeric cases. `ruff check` passes. GitHub Actions does not require raw Kaggle file or model artifact to run S0 tests. Create fixture result marked `EXAMPLE_UNSCORED` when any output shape examples needed. **Forbidden:** invented `risk_probability`, a placeholder classifier packaged as deployable, fully implemented S1–S8 endpoints, raw data in repo.

**Exit:** team can take `data/samples/applicant_a.json`, validate its types, calculate demo EMI and explain `dti=20` means 20%. Update active slice to S1 after review.

## 3. S1 — Raw-data, label, leakage and support audit

**Inputs:** team-held `archive (2).zip`; existing report archive and `cohort_audit.csv`/`feature_audit.csv`/`REVIVE_Feature_Quality.csv`. **Code:** `machine_learning/audit_raw.py`, `machine_learning/build_dataset.py` (reproducible streaming), tests against synthetic datasets with edge cases. **Generated:** trusted local `data_audit.json`, cleaned selected table under ignored local data directory, `data_dictionary_review.md` or ML research addendum. Never commit raw loan rows to public Git or share model-training PII without licence review.

**Tasks:**
1. Verify compressed archive contents, exact source/version/licensing, file and filtered-table hashes, dates/snapshot boundary.
2. Stream rows; parse `issue_d` month-year; enforce term exactly 36 and years 2011–2014; labels exact Fully Paid=0/Charged Off=1. Count exclusions *including unresolved* by cohort year; audit status maturity and missing/metadata rows.
3. Verify counts = 320,563 before any additional anomaly exclusion; if different, stop and reconcile rather than editing expected counts to fit output.
4. Generate train-year-only numeric summary and categorical vocab. Check outliers, invalid numbers, string sentinels/whitespace, and duplicates without assuming `member_id` identifies records.
5. Document which applicant/bureau attributes were known at underwriting, which fields are lender-assigned or post-outcome, and the `loan_amnt` lender-adjustment caveat. Mark unverified timing assumptions explicitly.
6. Split 2011–2012 dev; 2013 validation; 2014 untouched test, with labels and group counts. Store only de-identified secure local derived table.
7. Audit any unusually large year-to-year shifts and baseline missingness. Do not inspect test metrics or choose features using 2014 outcomes.

**Exit:** audit describes exactly what was dropped and why, and is reviewed by ML owner and integration owner. **No model victory claims** yet.

## 4. S2 — Statistical ML and calibrated artifact

**Code:** `machine_learning/train_model.py`, `machine_learning/evaluate.py`, pipeline unit tests and reproducible config. **Models:** DummyClassifier/prevalence, Logistic Regression baseline, XGBoost challenger; Random Forest optional. **Preprocessing:** numeric imputation from training folds only, missing indicator for `revol_util`, `Unknown` employment state, one-hot categorical vocab, scaling only if required by estimator; no post-loan features. `ColumnTransformer` and fitted estimator/calibrator must be persisted as one trusted deployable bundle or manifest-governed parts.

**Strict order:**
1. Dev 2011–2012 (57,571) supplies model fitting and hyperparameter selection with internal CV/holdouts.
2. 2013 (100,422) evaluates candidates, supports post-model calibration and selects an operating threshold if needed; if it trains a calibrator, its metrics cannot be presented as an unbiased final performance estimate.
3. 2014 (162,570) used **once** after model+preprocessing+calibration+policy/threshold are frozen, for out-of-time reporting. Important: freeze feature rules before opening its outcomes.
4. Record true metrics (AP, ROC-AUC, Brier, log loss, calibration plot, threshold confusion matrix), class counts, versions, confidence intervals if computed, and observed limits.
5. Build `artifacts/revive_risk_pipeline.joblib`, `model_manifest.json` with SHA and exact feature order, `model_card.md`, `metrics.json`, `calibration.csv` and `data_audit.json`.
6. Run manifest/load consistency and identical prediction tests between in-memory pipeline and reloaded Joblib. Ensure positive class corresponds to charge-off `1`.
7. If XGBoost underperforms baseline or calibration is poor, legitimately deploy Logistic Regression and explain decision. Do not assert “XGBoost wins” by brand name.

**Exit:** `predict_proba` produces real, finite values for valid held-out input and reproducible metrics. **Blocker:** if calibration/performance is not credible, do not mislabel scores as reliable default probabilities; use limitations and review whether an uncalibrated ranking-only prototype is scientifically appropriate before integration.

## 5. S3 — API and real model-backed assess service

**Current code locations:** `backend/app/main.py`, `api_routes.py`, `schemas.py`, `input_validation.py`, `model_loading.py`, `eligibility_policy.py`, `loan_affordability.py` and tests. Support checks are in `input_validation.py`. **Routes:** `/health`, `/api/v1/metadata`, `/api/v1/assess`; local `/docs` and `/openapi.json` require `REVIVE_DEV_DOCS=1` and default to disabled. Other endpoints should return 404 until their actual slices exist, not fake placeholders claiming completion.

**Tasks:** load trusted artifact once; check manifest/version/schema/SHA; map exact 11 inputs, verify category normalization and DTI derivation; withhold score on missing core evidence; use allowed `emp_length` unknown and `revol_util` imputation only with explanation; compute EMI and combined burden in USD; return rule checks independent of model probability; return valid `model_version`, `policy_version`, `target_definition`, `support`. Use explicit 422/503 paths.

**Acceptance:** FastAPI TestClient and local Uvicorn/Postman both exercise real score, missing-FICO WITHHELD, negative income 422, inconsistent DTI 422, backend model unavailable 503, math correctness. Cross-check `predict_proba` from API vs direct artifact on identical transformed inputs.

**Exit:** backend usable independently from frontend, meets scope and verified contract.

## 6. S4 — Three-page browser frontend with local API integration

**Completed at approved commit `95d93dc27c7b6e488b242710f8f66db595bc35fd`.** The archived slice specification is `docs/slice-spec-s4.md`. Use `docs/s4-design.md` as the authoritative UI specification. The completed S4 pages are `frontend/index.html` (Overview), `assessment.html` (Loan Assessment) and `results.html` (Assessment Results), shared CSS and vanilla JavaScript. The original S4 scope excluded S5–S7; accepted S5/S6 added their real functional pages, and accepted S7 extended Explore and added the genuine report. S8 preserves that six-page implementation.

**Tasks:** build tokens and accessible responsive navigation; fetch `/health` and `/api/v1/metadata`; populate supported categories and distinguish observed-support warnings from schema validation limits; submit exact typed assessment fields to `/api/v1/assess`; render genuine policy, historical risk, affordability, versions, evidence and limitations separately. Support USD, fixed 36 months, qualifying existing debt or DTI, all bureau fields, explicitly unknown evidence and a clearly labeled fictional applicant. Handle 422/503/timeouts, loading, missing evidence, unfamiliar categories, withheld predictions and stale-result invalidation. Never hardcode probabilities or duplicate server finance/inference logic.

**Integration and privacy:** use relative Fetch URLs behind a local same-origin proxy serving only `frontend/` and forwarding the existing S3 endpoints to loopback FastAPI. Keep S3 behavior unchanged. Full HTML navigation loses ordinary JavaScript memory: validate the volatile manual-state handoff and fictional-only session-storage rules in `docs/s4-design.md`; never store real applicant inputs/results persistently or put them in URLs.

**Acceptance:** all three pages work over local HTTP, a fictional browser assessment matches an independent call to the unchanged local FastAPI backend, and mobile/keyboard, 422/503/timeout, withheld, stale-edit and direct-load-empty states pass. Kaggle publication and public deployment are independent, separately approved later gates. S4 can proceed with the existing privately provisioned local model/backend. P1 differentiators remain for S5–S7.

## 7. S5 — Decision Stability Lab

**Completed and accepted at `ca32624155d825d8604e2107029bf6da5f212b1f`.**
The archived slice is `docs/slice-spec-s5.md`; the owner accepted its bounded
post-commit product-quality audit before activating S6.

**Current API approach:** reuse `POST /api/v1/assess` for one user-selected
scenario per comparison. Existing validation, finance, support checks and the
trusted model already support this path; a new batch route is unnecessary.
The earlier proposed `/stability` route and 12-scenario batch remain
unimplemented. Do not modify S3 behavior or introduce a frontend risk/EMI engine.

**Implementation:** add `stability.html`, pure scenario/comparison helpers, a
safe DOM renderer and a page controller; extend shared four-page navigation and
S4 patterns. Read the existing original assessment without overwriting it.
Keep hypothetical controls page-local; S7 may hand off only a genuine current
comparison through its bounded volatile report-section store. Default income changes
hold the returned existing debt fixed and send `dti:null`; explicit DTI mode
sends entered DTI and debt null so the backend derives replacement obligations.
Preserve the exact baseline financial pair for no-change/loan-only scenarios,
including the 0.5-percentage-point S3 tolerance. Keep the remaining eight model
features and 36-month term unchanged. Retain all missing-evidence/support and
historical/noncausal caveats.

**Comparison:** display original/scenario actual risk, EMI, existing debt,
combined burden and policy status. Use signed USD differences and risk/burden
percentage-point differences computed before rounding. No missing value becomes
zero. Charts start at zero and include text equivalents. Reset restores baseline
controls and clears hypothetical output. Edits, reset, newer submissions,
model changes, baseline loss and navigation invalidate stale asynchronous work.
Refresh resets the scenario; unsupported manual handoff gives the documented
empty/privacy state rather than persistent profile storage.

**Tests:** zero changes preserve actual risk/policy; loan-only changes preserve
financial inputs; −10% income uses fixed debt and backend-derived DTI; explicit
DTI replaces obligations without double counting; bureau/null/zero fields stay
unchanged. Cover invalid/WITHHELD/unavailable/support cases, actual policy flips,
unrounded delta units, cancellation, reset, safe DOM, privacy and navigation.
Run the complete suites and a fictional frontend-to-FastAPI/direct frozen-model
parity check. The previously proposed held-out stability experiment is deferred
and **NOT RUN**: S5 must not reopen the sealed 2014 holdout or change S2 evidence.

**Exit:** a reviewer can use the native REVIVE controls and see authentic
recomputation and financially consistent differences on desktop/mobile. Record
actual fictional inputs/outputs and checks in status.md. S5's owner-review and
local commit gate is complete. S6 is accepted and S7 is separately activated
below; push, merge, publication and deployment remain outside authorization.

## 8. S6 — Evidence Priority Engine

**Completed and accepted at `92a8e9357a699bd4fe02385f9fe1ee92e6d9e646`.**
The archived slice is `docs/slice-spec-s6.md`. S7 preserves this engine and adds
only its own finance comparison and report integration.

**Owner-approved scope:** a deterministic, explainable decision-impact policy,
not empirical sensitivity acquisition or formal value of information. The
original masked-data experiment remains preserved in ML_RESEARCH section 8 and
is **deferred / NOT RUN**; the 2014 holdout stays sealed. Do not fit reference
distributions, sample unknown values, assign ML importance scores or invent
probability-impact estimates. Functional synthetic tests are not a scientific
acquisition benchmark.

**API:** add the bounded `POST /api/v1/evidence/priority` contract in TRD 6.6,
reusing the existing strict AssessmentRequest, preparation, model-support and
affordability rules. Preserve S3–S5 assessment behavior and existing schemas.
The evidence route performs no model inference. `READY` means the evidence
requirements are met, not that a prediction was generated. Invalid/inconsistent
inputs remain 422; model/policy mismatches and unavailable service fail honestly.

**Priority:** version `evidence-impact-v1`, method
`decision-impact-policy-v1`. Sort blocking findings before review and then
informational findings. Within each tier, financial blockers precede risk-only
findings by the number of currently unavailable EMI/combined-burden outputs;
then use canonical feature order and issue code as stable ties. Explain the
actual dependency/effect for each finding, with source and correction action.
No arbitrary numeric weight is described as learned importance. Completeness
counts mean presence, not verified accuracy or supported model validity.

**UI:** add `explore.html` as Evidence Priority and extend only functional
five-page navigation. Read a recoverable original assessment or valid typed
volatile draft; drafts are explicitly unscored. Display completeness, ranked
cards, affected outputs, reasons, sources, next actions, and sufficient,
WITHHELD, incomplete, unsupported, loading and failure states. Link correction
back to the existing Assessment controls. No S7 alternative/report controls.

**Privacy/lifecycle:** keep manual inputs and rankings volatile. S6 originally
kept ranked output page-local; S7 adds only a bounded current-context worker
handoff of genuine output for reporting, without durable section storage.
Retain the existing bounded exact-fictional fallback only; direct loads without
recoverable input show an honest empty state. Refresh recomputes current input,
and reset/expiry/replacement/model change/newer work/navigation invalidate late
responses. Validate response shape and request/context identity; render text
safely and provide accessible announcements/focus and keyboard/mobile layouts.

**Exit:** exact ordering/dependency tests, unchanged 422 behavior, complete
Python/JavaScript suites, Ruff/dependency/syntax/links/Git hygiene, frozen hashes,
and real fictional browser-to-FastAPI examples with desktop/mobile screenshots.
Record actual outputs and coverage limits in status.md. S6's owner-review and
local commit gate is complete; the separately authorized S7 slice follows.

## 9. S7 — Responsible Alternatives and decision report

**Completed and accepted at `de8d13e81d6e063365f7470a91dcc2e2e477d2d5`.**
The exact completed specification is archived in `docs/slice-spec-s7.md`.
The owner-approved source push is complete; its former stop boundary is historical.

**Scope:** finance-only Responsible Alternatives on the existing Explore page,
preserving S6 evidence, and a functional printable `report.html` as the sixth
page. No model predictions are computed for alternative amounts. Original
historical risk and genuine available S5 sensitivity remain separately sourced.
The original proposed scored-candidate research in ML_RESEARCH is preserved,
but no risk-improvement, optimality, causal or approval claim is introduced.

**API and candidates:** add the bounded `POST /api/v1/alternatives` contract in
TRD 6.7 with strict validation and shared preparation, finance, policy and support.
Require an explicit positive minimum borrowing need no greater than the request.
Generate 90% and 80% of the requested amount rounded down to cents, plus the
smallest cent amount at or above the larger of stated need and observed amount
minimum. Deduplicate, filter to positive supported amounts at/above need and
strictly below the original, sort descending and cap at three. No arbitrary
large grid, zero-loan solution or silent alteration of other applicant facts.
Keep 36 months, 12% nominal reducing-balance APR, excluded fees and the
illustrative 40% guideline. This APR is not a lender quotation.

**Comparison:** preserve the original and show baseline/alternative EMI, existing
debt, combined burden, total interest/repayment, illustrative policy/checks,
signed financial differences and the tradeoff of less financing. Incomplete
income/debt may yield an explicitly partial EMI-only comparison with null burden
and REVIEW; never assume missing financial facts are zero. If no valid supported
smaller amount meets need, explain honestly. Alternative historical risk is
NOT_COMPUTED, not a false WITHHELD or approval signal. Keep context/version,
request-size and candidate-count bounds, and safe 422/409/503/error recovery.

**State:** share the existing Explore workspace rather than opening a competing
worker port. Genuine evidence, sensitivity and alternatives may use one bounded
volatile section handoff keyed to current original/draft identity and model/policy
context with the existing expiry. New source, reset, expiry or context changes
clear/invalidate sections and stale work. New sections must never be serialized
into the exact-fictional original-workflow session fallback. Loss or unsupported
worker recovery becomes an explicit missing/stale section, not an invented one.

**Client report:** assemble actual current original submitted details, assessment
date/model, risk or WITHHELD, policy reasons, EMI/burden, evidence completeness
and ranked findings, genuine recoverable S5 observations and genuine alternatives.
State section timestamps, assumptions, provenance, historical US limitations,
noncausal caveats and demo-only scope. Do not imply an audit certification or
lender approval. Missing/unavailable/stale sections have explicit explanations.
Provide an accessible Print / Save as PDF action using browser printing and a
print stylesheet; no PDF-generation dependency, database or external transmission.

**Acceptance:** full regression suites and shared-helper EMI/burden/policy parity,
boundary/minimum/support/invalid/zero/null tests, real fictional API/UI cases,
preserved S6 rankings, exact report-section/context integrity, complete and lost
section cases, safe text/privacy, timeout/offline/stale/reset/refresh/navigation,
desktop/mobile and verified print preview/action. Run Ruff/dependencies/syntax,
links/Git hygiene and frozen-artifact checks. Record actual outputs and coverage
limits in status.md. Owner-authorized S7 source push is permitted. S8, merge, Kaggle publication and
deployment remain excluded.

## 10. S8 — Release and demo verification

**Completed and accepted locally at `68979427f12d96189f8e894b8e326def08057633`.**
The exact completed specification is archived in `docs/slice-spec-s8.md`. The
28-file source commit did not authorize or perform a push or public deployment.
The following implementation gate is preserved as the S8 checkpoint.

**Original authorization:** local readiness only on `feature/s8-deployment` from the
approved S7 baseline. Archive S7, preserve all functional/scientific contracts,
and prepare one exact-Python production ASGI/container package serving frontend
and API on one origin. Keep the trusted model/manifest/audit private in runtime
mounts; preserve the original loader and add truthful `/readyz` without changing
existing `/health`. Default-deny static/build paths, safe logs, bounded requests,
nonroot container and unchanged pinned dependencies are required.

**Verification:** full automated suites, lint/dependencies, actual fictional
same-origin production inference/finance/S5–S7, missing/withheld/error/recovery,
browser/print/privacy/security checks, resource/startup observations and Docker
build/runtime where available. Do not reopen the 2014 holdout or rerun scientific
evaluation. Use stored metrics and exact hash comparisons. The S6 masked-data
benchmark remains deferred / NOT RUN, not a release deliverable disguised as
completed research. Record unavailable coverage honestly.

**Deliverables:** [deployment runbook](docs/FUTURE_HOSTING.md), provider price/
capacity/cold-start/private-provisioning assessment from official sources,
[HOD guide and submission checklist](docs/hod-demonstration.md), current docs,
actual test/runtime evidence and limitations. Separate owner approval is required
for payment/credentials/private host provisioning, public deployment, model
publication and S8 commit/push/merge. Only after approved external checks may
the live HTTPS frontend/API URL be claimed. The Kaggle Models URL/version is a
distinct near-November-21 publication gate; visibility/licensing remain pending.

## 11. Isolated S9 research and academic cleanup

The owner subsequently approved academic cleanup on `codex/academic-cleanup`
from the accepted S8 source baseline. Preserve the completed isolated S9
experimental workflow/results and all frozen production science. Remove the
uncommitted runtime-mode switch and unnecessary cloud/container launch machinery
from default application operation. The private backup records the earlier draft.

**Application:** use root `requirements.txt` and one
`python local_execution/run_app.py` process at `http://127.0.0.1:8000`. Serve all six HTML
files/seven experiences and unchanged business APIs on that origin. Use clearer
backend/frontend module names and imports without changing calculations, schemas,
privacy or model behavior. Provide an exact feature-to-function code walkthrough.
Archive redundant S0 planning copies and the full S8 runbook, preserving history
and working links; retain a short optional hosting guide.

**Research remains isolated:** approved 2011–2012 development and disjoint 2013
calibration/selection, fixed protocol and fold-local preprocessing. The actual
Logistic/Random Forest/stacking/PCA comparison is exploratory reused-validation
evidence, not a new independent test or a reason to replace production. No new
training, holdout access, live selector or publication belongs to cleanup.

**Exit:** complete Python/JavaScript regression, lint/dependencies, genuine
fictional one-process API/browser checks, static/private-path denial, integrity
and link/Git hygiene. Record exact final files and actual results in status.
Stop before committing, pushing, merging, cloud deployment or Kaggle publication.

## 12. Parallel workflow, branch strategy and conflict prevention

- ML owner owns `machine_learning/` and model artifact manifest creation; backend consumes published contract, not ML-internal column guesses.
- Backend owner owns `backend/` and endpoint response schemas; frontend owner works from checked-in `schemas.py`, documented JSON and tests, not duplicated business logic.
- Frontend owner owns `frontend/`; fixture data can be used in local design tests **labelled synthetic**, but never claimed live.
- Integration owner owns CI, Postman, `.env.example`, release checklist and merge queue; may not rewrite scientific results to match pitch.
- Shared code changes: file-lock/PR ownership by module, rebase before merge, run full test suite; accept only one source of truth per definition.
- Never allow coding agents to concurrently modify `AGENTS.md`, active `slice-spec.md` and `status.md` without human coordination. Only integration owner closes slices in status.

## 13. Operational fallback hierarchy if time becomes tight

1. Preserve **correct real model + policy + FastAPI + one public browser frontend assessment** above all bells and whistles.
2. Preserve one well-tested **Stability Lab**; it is the best visual differentiator.
3. Add alternatives with true EMI, keeping unsupported risk changes explicitly omitted.
4. Preserve the transparent tested S6 decision-impact policy. A future sensitivity-acquisition ranking requires separately authorized research and actual evaluation; never invent a score or claim acquisition superiority.
5. Drop SHAP, optional charts, P2 simulations and visual decoration before scientific integrity or live connectivity.

A hackathon deadline is a deadline, **not** permission to fake a capability. State incomplete features transparently.

## 14. Template for recording slice completion

```markdown
### Slice S<N> closeout — YYYY-MM-DD HH:MM UTC
- Owner and merged PR/commit: ...
- Files changed: ...
- Tests executed: ... (real stdout/links)
- Scientific gate results: ... (where applicable)
- Deployment verification: ... / not applicable
- Limitations and residual risks: ...
- Status decision: PASS / BLOCKED (approved by ...)
- Next active slice: S<N+1>
```

A slice is never complete solely because an AI coding agent says “done.” See [TESTING.md](TESTING.md) for formal gates.

## Faculty submission roadmap

Deadline: November 21, 2026. The submission requires a verifiable Kaggle Models URL and version. The live prediction API URL is separate. See docs/s3.5-academic.md.

S3.5A prepares the academic brief, local private Kaggle package and hosting handoff independently of publication. Kaggle publication is deferred until closer to November 21, 2026 and requires separate owner approval; public visibility and Apache-2.0 licensing are pending decisions. No account-side visibility has been verified by this work. S4 completes Overview, Loan Assessment and Results against the unchanged local FastAPI backend. Continue with S5 Decision Stability, S6 Evidence Priority, S7 Alternatives/Decision Report and S8 release rehearsal. Planning targets are S3.5A by Nov 15, local S4 by Nov 17, S5–S7 by Nov 19 and release checks on Nov 20; publication and deployment retain their separate approval gates. That earlier critical-path deferral is historical: the owner now authorizes isolated S9 Random Forest, justified stacking and controlled optional PCA research, without changing the frozen production release.
