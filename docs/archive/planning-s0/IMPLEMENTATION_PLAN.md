> Historical S0 planning snapshot, retained for provenance. It is not current agent/application guidance. Follow [root AGENTS](../../../AGENTS.md), [current status](../../../status.md) and [active slice](../../../slice-spec.md).

# REVIVE — Implementation Plan: Verified Vertical Slices

**Document ID:** REVIVE-PLAN-001 | **Version:** 1.0 | **Date:** 2026-11-11  
**Approach:** contract-first, tested vertical slices; four-person parallel work only after shared interfaces are agreed.  
**Status:** PLANNED. **No trained model, API, UI, or deployment is claimed to exist.** Cross-references: [PRD.md](PRD.md), [TRD.md](TRD.md), [ML_RESEARCH.md](ML_RESEARCH.md), [APP_FLOW.md](APP_FLOW.md), [AGENTS.md](AGENT_RULES.md), [TESTING.md](TESTING.md), [slice-spec.md](slice-spec.md), [status.md](status.md).

## 0. Work protocol and nonnegotiables

**Definition of a vertical slice:** a small feature passing through the **real applicable layers** (data/model or formula → backend → frontend or test client → tests → documentation) with observable behaviour. Early research slices may be CLI+artifact+tests with no UI: do not invent empty UI or database layers for symmetry. Do not start the next slice until the previous slice's exit evidence has been recorded in `status.md`.

**Operating model:**
1. Before changes, read `AGENTS.md`, `status.md`, active `slice-spec.md`, then relevant canonical doc.
2. Agent posts a short edit plan: files touched, external dependencies, acceptance tests and assumptions; human approves risky scope changes.
3. Work on a feature branch named `slice-N-short-task`; add code and meaningful tests together.
4. Run checks and capture actual output; no invented green tests or metrics.
5. Integration owner reviews diff/API contract, merges and updates `status.md` with results and next slice.
6. Freeze `slice-spec.md` for one slice at a time. Every slice must have a negative scope list.

**Critical path:** `S0 → S1 → S2 → S3 → S4 → S5 → S6 → S7 → S8`. Parallel backend/frontend scaffolding is fine only once S0 contract is frozen; the release must still pass ordered gates. `S9` is optional, never a launch blocker.

## 1. Slice register and dependencies

| Slice | Deliverable | Required owner(s) | Dependency | Exit evidence |
|---|---|---|---|---|
| S0 | Repo, schema/spec freeze, CI skeleton, synthetic fixtures | Integration + backend + ML | None | Importable contract, schema tests, CI baseline |
| S1 | Cohort raw audit, quality exclusions, leakage report | ML + reviewer | S0 | `data_audit.json`, counts, anomaly report, hashes |
| S2 | Trained, compared, calibrated artifact and model card | ML | S1 | Manifest/artifact, validation & untouched test report |
| S3 | Real FastAPI `/assess`, `/health`, `/metadata`, policy + EMI | Backend + ML | S2 | Postman and TestClient passing with true model |
| S4 | Streamlit form + assessed result + deployment connectivity | Frontend + integration | S3 | Local + deployed E2E screenshot/proof and tests |
| S5 | Decision Stability | Backend + frontend | S4 | Scenarios recalc real model + accounting invariants |
| S6 | Evidence Priority | ML + backend + frontend | S5 | Rank algorithm benchmark + UI with no fake priority |
| S7 | Alternatives + final decision report | Backend + frontend | S6 | Valid amounts, EMI arithmetic, tradeoffs, report fidelity |
| S8 | Release audit, presentation, public URLs | All | S7 | `TESTING.md` release checklist, public URLs, model card |
| S9 | Selection Bias Observatory / 24-60 EMI-only | Optional | S8 | Separately tested, truthful addition |

### Why the plan is sequenced this way

Without a valid calibrated model and manifest, a polished UI would risk hardcoded predictions. Without a stable `/assess` contract, three feature teams will write inconsistent definitions of income, DTI and term. Without a real baseline assessment, Stability/Evidence/Alternatives cannot honestly claim to be integrated. The plan intentionally puts **science before showmanship**, while allowing the team to scaffold UI with clearly marked synthetic fixed contract fixtures in tests (never false E2E claims).

## 2. S0 — Project setup and contract checkpoint (ACTIVE FIRST SLICE)

**Goal:** establish shared API vocabulary and reproducible development before manipulating 1.3M outcome labels. **Inputs:** planning pack, professor's teaching example, audited CSV reports. **Implementation changes:** create repository tree, `.gitignore`, `.env.example`, `README.md`, `backend/app/schemas.py`, package initialisation, `backend/app/finance.py` tests, CI skeleton, `samples/applicant_a.json` containing **fictional** values. Basic Pydantic models compile; no actual `/predict` or scored user interface yet.

**Runtime:** Python 3.13.3. **Decisions to verify:** package lock choice; whether `term_months` must equal 36 at risk stage; schema supports `null` evidence; DTI and monthly debt relationship; API namespace `/api/v1`; output enums; 12% monthly amortisation. In `ML_RESEARCH.md`, confirm how selected 11 fields map to Pydantic types and features; avoid importing a model in schema tests.

**Test gate:** `pytest` passes schema and EMI tests with source-controlled expected numeric cases. `ruff check` passes. GitHub Actions does not require raw Kaggle file or model artifact to run S0 tests. Create fixture result marked `EXAMPLE_UNSCORED` when any output shape examples needed. **Forbidden:** invented `risk_probability`, a placeholder classifier packaged as deployable, fully implemented S1–S8 endpoints, raw data in repo.

**Exit:** team can take `samples/applicant_a.json`, validate its types, calculate demo EMI and explain `dti=20` means 20%. Update active slice to S1 after review.

## 3. S1 — Raw-data, label, leakage and support audit

**Inputs:** team-held `archive (2).zip`; existing report archive and `cohort_audit.csv`/`feature_audit.csv`/`REVIVE_Feature_Quality.csv`. **Code:** `ml/audit_raw.py`, `ml/build_dataset.py` (reproducible streaming), tests against synthetic datasets with edge cases. **Generated:** trusted local `data_audit.json`, cleaned selected table under ignored local data directory, `data_dictionary_review.md` or ML research addendum. Never commit raw loan rows to public Git or share model-training PII without licence review.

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

**Code:** `ml/train_model.py`, `ml/evaluate.py`, pipeline unit tests and reproducible config. **Models:** DummyClassifier/prevalence, Logistic Regression baseline, XGBoost challenger; Random Forest optional. **Preprocessing:** numeric imputation from training folds only, missing indicator for `revol_util`, `Unknown` employment state, one-hot categorical vocab, scaling only if required by estimator; no post-loan features. `ColumnTransformer` and fitted estimator/calibrator must be persisted as one trusted deployable bundle or manifest-governed parts.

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

**Code:** `backend/app/main.py`, `schemas.py`, `validation.py`, `inference.py`, `policies.py`, `finance.py`, `support.py` and tests. **Routes:** `/health`, `/api/v1/metadata`, `/api/v1/assess`; `/docs` automatically generated. Other endpoints should return 404 until their actual slices exist, not fake placeholders claiming completion.

**Tasks:** load trusted artifact once; check manifest/version/schema/SHA; map exact 11 inputs, verify category normalization and DTI derivation; withhold score on missing core evidence; use allowed `emp_length` unknown and `revol_util` imputation only with explanation; compute EMI and combined burden in USD; return rule checks independent of model probability; return valid `model_version`, `policy_version`, `target_definition`, `support`. Use explicit 422/503 paths.

**Acceptance:** FastAPI TestClient and local Uvicorn/Postman both exercise real score, missing-FICO WITHHELD, negative income 422, inconsistent DTI 422, backend model unavailable 503, math correctness. Cross-check `predict_proba` from API vs direct artifact on identical transformed inputs.

**Exit:** backend usable independently from frontend, meets scope and verified contract.

## 6. S4 — Streamlit application and integrated base deployment

**Code:** `frontend/app.py`, optional components, UI tests, local/deployed smoke script. **Flow:** landing/methodology → applicant form → assessment (policy, actual risk or withheld, affordability) → limitations; navigation placeholders may be displayed as disabled “Not yet available” with accurate status, not fake simulated features.

**Tasks:** read server metadata, use labels and USD units, show 36-month term, borrower's existing debt and model DTI separately, enter actual bureau fields, load fictional applicant, call API via configurable URL, handle 422/503/timeouts and provider cold start, prevent stale result reuse, display model cohort and review warnings. Test mobile layout and accessibility.

**Acceptance:** local end-to-end, deployed API `/health`, public frontend can actually assess sample; no probability coded in frontend, no non-36 scored option. **Release not yet complete:** P1 differentiators remain to implement.

## 7. S5 — Decision Stability Lab

**API:** `POST /api/v1/stability`. **Implementation:** same assessor/policy service; no duplicate fake risk logic. Implement signed shocks `-40..+40` with recorded fixed existing debt; support loan-amount variations; max 12 scenarios per request. Return effective feature values, model p if available, `delta_pp`, policy flip, observed-support warnings, affordabilities.

**Tests:** zero-shock exactly same p and policy, −10% income uses consistent DTI formula, unchanged bureau fields, correct units, policy flip only on actually recomputed rule; no unsupported scenario silently accepted, no fabricated p increase. Evaluate stability behaviour on held-out cases as predeclared experiment.

**Exit:** reviewer can move a control and see authentic recomputation and finance changes. A scenario is hypothetical, not a causal or future guarantee.

## 8. S6 — Evidence Priority Engine (high scientific scrutiny)

**API:** `POST /api/v1/evidence/priority`. **Minimum useful behaviour:** correctly list missing known feature keys; withhold complete-score when missing critical; suggest which **specific** missing evidence to verify next, with a method label. The differentiator only qualifies as **sensitivity-ranked** after training-only candidate distributions and an evaluated ranking are implemented.

**ML research tasks:** masked held-out feature experiments and baselines (random/most missing/global importance), avoid 2014 test-driven tuning; define priority metric (e.g., risk-range width and potential policy flips) and candidate assumptions, selected cost weights if any; quantify effectiveness against baseline. Ensure FICO and income candidates are realistic, no arbitrary values masquerading as predicted outcomes. If algorithm fails scientific test, ship **transparent required-fields checklist**, **not** a falsely branded high-confidence evidence AI engine.

**Performance:** limit candidate draws per missing field; batch pipeline calls; cache reference distributions from trusted training artifact; do not persist applicant data; P95 under budget where hosting permits.

**UI:** mark field unknown → score withheld if critical → evidence ranking or honest unavailable fallback → enter actual fictional value → reassess.

**Exit:** algorithm and metric documented in report; an actual benchmark run is stored in metrics; no hardcoded importance claim without evidence.

## 9. S7 — Responsible Alternatives and decision report

**API:** `POST /api/v1/alternatives`. Candidate amount factors proposed `[1.0,.9,.8,.7,.6]`, filtered by financing minimum, development-derived model support and policy rules, no zero/nonpositive amount, no amount above request. Always term 36 for risk outputs and APR 12% illustrative. For each compute precise EMI, interest, total payment, combined burden, policy and descriptive risk, output trade-off. Sort deterministically and explain why no feasible candidate exists if that happens.

**Client report:** latest input snapshot and server results, model version/target/policy, timestamp, selected evidence/scenario data and limitations; download Markdown/text, not a false lender approval letter. Add transparent no-feasible-results view, total-cost tradeoffs, and “smaller amount means less financing” warning.

**Acceptance:** amortisation invariants, candidate filtering, monotonic EMI with amount at fixed rate/term, no artificial monotonic ML risk assertion, no 60-month model scoring, report values identical to returned API, no sensitive real data required.

## 10. S8 — Release and demo verification

**Tasks:** clean install from README; pass unit, API, frontend, model science and deploy smoke gates; verify real data source terms; confirm model hash; test model unavailable/cold starts; load fictional case and run complete 3–5-minute presentation; collect Postman exports; capture verified calibration results with actual metrics, not placeholder numbers; test public URLs from an unrelated browser session. Secure environment variables and model distribution. Report all non-completed features honestly and keep older unsupported claims out of slides.

**Deliverables:** publicly reachable backend `/docs`, API health and frontend, repository/README, trusted model artifact distribution, model card, metrics, structured evidence benchmark, decision report demo, screenshot/video if desired, and explicit known limitations. **Do not claim deployed until URLs work and smoke tests pass.**

## 11. S9 — Optional enhancements only if gates pass

A selection-bias explorer for rejected vs funded file distributions (date/field compatibility caveats; no inferred repayment on rejected). Separate 24-/60-month **EMI-only** illustrations with a null model-risk output. SHAP only if correctly tested, performance acceptable and proper output scale documented. Do not start formal causal inference, LSTMs or multimodal verification during P0/P1 work.

## 12. Parallel workflow, branch strategy and conflict prevention

- ML owner owns `ml/` and model artifact manifest creation; backend consumes published contract, not ML-internal column guesses.
- Backend owner owns `backend/` and endpoint response schemas; frontend owner works from checked-in `schemas.py`, documented JSON and tests, not duplicated business logic.
- Frontend owner owns `frontend/`; fixture data can be used in local design tests **labelled synthetic**, but never claimed live.
- Integration owner owns CI, Postman, `.env.example`, release checklist and merge queue; may not rewrite scientific results to match pitch.
- Shared code changes: file-lock/PR ownership by module, rebase before merge, run full test suite; accept only one source of truth per definition.
- Never allow coding agents to concurrently modify `AGENTS.md`, active `slice-spec.md` and `status.md` without human coordination. Only integration owner closes slices in status.

## 13. Operational fallback hierarchy if time becomes tight

1. Preserve **correct real model + policy + FastAPI + one public Streamlit assessment** above all bells and whistles.
2. Preserve one well-tested **Stability Lab**; it is the best visual differentiator.
3. Add alternatives with true EMI, keeping unsupported risk changes explicitly omitted.
4. Add Evidence Priority **only as genuine scored prioritisation if evaluated**; otherwise honest missing-evidence workflow.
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
