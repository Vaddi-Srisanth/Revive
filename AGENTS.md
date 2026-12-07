# AGENTS.md — REVIVE Coding Agent Constitution

**Document ID:** REVIVE-AGENT-001 | **Version:** 1.0 | **Date:** 2026-11-11  
**Applies to:** Codex, OpenCode, other AI coding agents, and human contributors.  
**Read first:** [status.md](status.md), [slice-spec.md](slice-spec.md), [PRD.md](PRD.md), [TRD.md](TRD.md), [ML_RESEARCH.md](ML_RESEARCH.md), [APP_FLOW.md](APP_FLOW.md), [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md), [TESTING.md](TESTING.md).

## 1. Mission and prioritisation

Build **REVIVE**, a demonstrative US historical loan-eligibility and charge-off-risk decision-support app, **not** a generic loan approval classifier. Exactly these P0/P1 goals: trustworthy modelling, explicit policy, Decision Stability, Evidence Priority, Responsible Alternatives, transparent report. Keep the professor's offline Joblib → FastAPI → Postman → browser frontend/deployment learning flow. The original REVIVE X advanced causal twin/agents/sequence/psychometric/climate modules are **not** requested functionality. No chatbot.

**Order of truth:** measured raw data > verified source definitions > tested model behaviour > app contracts > unverified idea/pitch. Never optimise for an attractive demo by falsifying model outputs. The expected product can say “insufficient evidence” or “no feasible alternative.”

## 2. Canonical documents and conflict-resolution order

| Question | Canonical file |
|---|---|
| Product scope, what problem and non-goals | `PRD.md` |
| Data cohort, label, features, scientific claims, metrics | `ML_RESEARCH.md` |
| API schemas, units, endpoint names, model packaging | `TRD.md` |
| User journey, visuals, error states, demo story | `APP_FLOW.md` |
| Dependency sequence and completion criteria | `IMPLEMENTATION_PLAN.md` |
| Current permitted edits / active slice | `slice-spec.md` |
| Automated/manual test standards | `TESTING.md` |
| What is actually built, failing, or blocked | `status.md` |

**If the documents conflict:** stop. Do not guess silently. Identify the conflict with exact file/section, propose a minimal change, obtain project owner approval, update all affected contracts and tests together. `slice-spec.md` controls **what may be implemented now** but cannot override scientific/legal restrictions.

## 3. Required workflow for every coding-agent turn

1. Read this file, `status.md`, active `slice-spec.md`, and the canonical document for the work. Determine current slice; if none is active, ask the integration owner rather than expanding scope.
2. **Before editing**, provide an explicit plan stating: goal, files to touch, assumptions, cross-module dependencies, tests, potential model/data risks, and what is *out of scope*.
3. Make the smallest complete change; no speculative frameworks, whole-repo rewrite, or unrelated dependencies.
4. Add/modify tests with code; use synthetic fixtures with clear labels and deterministic seeds.
5. Run only the relevant verification commands available; report commands and exact actual results. If a tool/run is unavailable, say **NOT RUN**, never `PASS`.
6. Show change summary plus unresolved issues. Do not mark a slice complete without integration-owner review and evidence in `status.md`.
7. Stop at slice boundary. A future slice may be proposed but not implemented without updated `slice-spec.md`.

**No permission to silently:** rewrite model target, move year boundaries, add a new ML feature, redefine DTI, change the illustrative APR or 40% demo rule, use an INR/CIBIL mode, invent sample metrics, rebrand a required-field warning as Value of Information, or remove limitations to improve appearance.

## 4. Scientific integrity rules — strict

- **Target:** `Charged Off=1`, `Fully Paid=0`; 2011–2014, 36-month, resolved loans, provisional until raw audit gate. Do not label all `Current` as successful and never label `Rejected` as default.
- **Splits:** development 2011–12, validation 2013, untouched 2014 test. No training transformations fit on validation/test, no SMOTE before split; do not select a model using final test metrics.
- **11-feature exact model contract:** `loan_amnt`, `annual_inc`, `dti`, `emp_length`, `home_ownership`, `purpose`, `fico_range_low`, `delinq_2yrs`, `revol_util`, `inq_last_6mths`, `open_acc`; `term_months=36` metadata only. Source and temporal caveats must remain.
- **Forbidden leakage fields:** `loan_status` as input; post-payment `recoveries`, `out_prncp`, `total_pymnt`, `last_pymnt_d`, `last_fico_range*`, hardship/settlement; lender-determined `int_rate`, `grade`, `sub_grade`, `installment`, `funded_amnt*` for this pre-pricing model.
- `dti` is **percentage points of qualifying existing obligations**, not a 0–1 decimal and not combined new-loan burden. Recompute from fixed existing obligations when income changes.
- `emp_length` absent → **Unknown**, never zero years. `revol_util` may be imputed from **train-only** median and explicitly flagged. Missing required bureau/income facts ⇒ score **WITHHELD**, not arbitrary values.
- Predictions must originate from loaded, trusted artifact's actual calibrated prediction. Always verify `classes_` positive label. If no trained model exists, keep endpoint unavailable and do not fake output.
- Use terms **model sensitivity / illustrative scenario** instead of proven causal impact; a calculated probability shift is not a guaranteed improvement in actual borrower outcomes.
- Risk model evaluated on funded historical US loans is not demonstrated for rejected loans, present-day portfolios or Indian applicants. Preserve USD, FICO, cohort and selection limits in UI and docs.
- Claims of model accuracy, explainability, calibration, fairness, out-of-distribution detection, evidence ranking performance and production readiness require **stored reproducible evidence**.

## 5. Finance and product-policy rules

- Illustrative annual nominal APR = `0.12`, monthly reducing balance `r=APR/12`, 36 payments for scored candidates; fees excluded. Do **not** call this a 12% *flat* rate.
- EMI computed server-side with full-precision internal values and rounded only for presentation. Combined burden uses **existing monthly debt + proposed new EMI**, while model DTI **excludes** proposed EMI.
- 40% combined burden is an illustrative **review guideline**, not a mandated RBI, US, or lender approval threshold. `PASS` in policy ≠ actual approval. Rejection must not be solely a model probability threshold.
- Alternatives cannot promise a lower default likelihood. Loan candidates must be >0, not above requested amount, above meaningful declared minimum need, 36-month for model scoring, within development-data support; show total borrowing cost and financing tradeoff.
- Risk classification threshold, if provided, is validation-selected and used for descriptive risk categorisation only; no blanket approve/reject logic.

## 6. API, code and architecture rules

- API v1 endpoints (exact): `GET /health`; `GET /api/v1/metadata`; `POST /api/v1/assess`; `POST /api/v1/evidence/priority`; `POST /api/v1/alternatives`. Implement only endpoints in active slice; do not return mock 200 success for incomplete future modules.
- Stability Lab compares the original assessment with a hypothetical scenario assessed through the existing `POST /api/v1/assess` endpoint. There is no dedicated stability endpoint.
- Put Pydantic contracts and normalisation in `backend/app/schemas.py` and `input_validation.py`. Centralise model calls in `model_loading.py`, policies/finance in `eligibility_policy.py` and `loan_affordability.py`; no duplication in browser frontend.
- API must return `risk.status=AVAILABLE|WITHHELD`, real probability or `null`, `eligibility.status=PASS|REVIEW|FAIL`, explicit next action, support warnings, target/model/policy version. HTTP 422 invalid typed input; 503 missing model; 200 permitted evidence-null draft with score withheld.
- Frontend reads `/metadata`, sends typed requests to backend, handles unavailable/timeout/422, clears stale results on edit. No model training, API keys or invented risk numbers on frontend.
- Use descriptive functions, type hints, pure math where practical, fixed seed for experiments, docstrings for non-obvious financial semantics, and small testable modules. No unnecessary DB, complex Docker/Kubernetes, React migration, LLM prompts or auth.
- Version dependencies, make project boot on clean environment, pin trusted artifact hash, never unpickle untrusted data, restrict application JSON size and scenario count.

## 7. Data security, privacy, and repository hygiene

Never commit raw accepted/rejected loan files, full borrower records, credentials, `.env`, private access tokens, personally identifying info, or unlicensed external data. Use a `data/samples/` path with **fictional** non-identifying records. `.gitignore` large dataset/archive files and generated artifacts unless a deployment-specific release review explicitly approves trusted model bytes. Minimise runtime request logging; no saving the user's financial inputs on backend for v1. No identity-document upload, credit bureau scraping, bank logins, real customer onboarding, or real loan decision automation.

**Git branches and ownership:** ML owner `machine_learning/`, backend owner `backend/`, frontend owner `frontend/`, integration owner shared docs/CI/release; obtain approval before modifying another owner's canonical contract. Integration owner merges and keeps cross-module assertions consistent. Do not commit as another team member or rewrite Git history without permission.

## 8. Testing and claim discipline

Tests are evidence, not proof by assertion. Follow [TESTING.md](TESTING.md). Every bug fix adds a regression test. Ensure null scores stay null for missing FICO; 0 is a valid count and must not be treated as absent; negative/NaN/infinite inputs produce typed errors; and changing annual income recomputes DTI consistently.

**Allowed:** unit mocks, temporary synthetic fixtures, dummy API responses **in tests only** if clearly labelled; dataset samples for local exploratory development after licensing/privacy review. **Not allowed:** shipping a dummy classifier as real, writing fake `metrics.json`, screenshots depicting measured score shifts that no model returned, prefilled dashboard charts mislabelled as actual, or silent `except: return 0.5` score fallback.

**Research claims gate:** no “calibrated model” until actual calibration; no “best XGBoost” until proper comparison; no “SHAP explanation” without validated attribution; no “Evidence Priority” based on hardcoded rank unless labelled rules fallback; no “ready for bank” without security/legal validation.

## 9. Failure modes and escalation

**Stop and flag** when:
- exact raw-data counts contradict audited 320,563 selected cohort;
- any shortlisted feature appears post-decision or wrong unit;
- chosen model/candidate suffers invalid calibration or poor support;
- artifact hash/schema mismatches API;
- experiment asks to use test data to tune;
- a requested UI feature requires unavailable real-world data;
- an API change breaks existing clients/tests;
- someone requests actual approval decisions or live applicant PII collection.

When blocked, document **symptom → evidence → proposed options → recommendation → human decision needed** in `status.md`. Do not fabricate a workaround or silently repurpose the outcome definition.

## 10. Required completion-report format

```markdown
### Implementation report — S<N> / task name
- Objective: ...
- Edited files: ...
- Test commands actually run: ...
- Results: ... (PASS/FAIL/NOT RUN with concise evidence)
- Data/model/scientific assumptions touched: ...
- Known limitations / unresolved issues: ...
- New dependencies / schema changes: ...
- Suggested next action: ...
```

**Instruction to an agent starting work:** Implement **only** the current `slice-spec.md`; tell the integration owner when tests pass, then stop. Do not declare the entire REVIVE product ready just because your slice is complete.

## Faculty submission roadmap

Deadline: November 21, 2026. The submission requires a verifiable Kaggle Models URL and version. The live prediction API URL is separate. See docs/s3.5-academic.md.

Follow the faculty submission gates in IMPLEMENTATION_PLAN.md. Publication and deployment require separate approval.


## Current academic application entry point — November 14, 2026

The owner-approved cleanup uses `python local_execution/run_app.py` on loopback port
8000, with root `requirements.txt` aggregating the unchanged backend/ML pins.
One `backend.app.web_app:create_web_app` application serves the six approved
HTML pages/seven experiences and the existing API. `main.py` owns startup;
`api_routes.py` owns route registration. Current shared browser modules are
`api-client.js`, `loan-contract.js` and `ui-components.js`.

Follow the active root slice/status. Historical S0 duplicates live in
`docs/archive/planning-s0/` and are not current instructions. The original S8
runbook is archived; cloud/container/runtime-switch instructions do not define
default startup. Isolated S9 research remains outside inference and may not alter
production artifacts or reopen the consumed holdout. See
[code walkthrough](docs/CODE_WALKTHROUGH.md). Stop before committing or any
external action unless the owner separately authorizes it.


## Manual source navigation and latest source-only publication scope

Every source folder has exactly one `00_FOLDER_GUIDE.txt` for Finder/File Explorer
navigation and HOD explanation. Keep these guides synchronized with immediate
files and real function names. Existing license/source TXT files are not duplicate
guides. Do not create guides inside `.git`, virtual environments, caches, ignored
data/artifacts or private approval directories. Source comments explain purpose,
inputs/outputs and scientific/privacy limits without changing behavior.

The latest owner instruction authorizes a reviewed commit/push only to the
existing Revive origin on `codex/academic-cleanup` after verification. Preserve
all history/default branch/visibility and keep model data/credentials private.
No merge, release, public deployment, payment or Kaggle publication is authorized.


## Owner-approved local Review Records exception — November 20, 2026

The active slice permits a separate loopback-only FastAPI/MySQL application for fictional labels, notes and workflow status. It adds no routes to the existing inference app. The v1 inference, volatile applicant-input and privacy rules continue to apply. Review Records never persists assessment inputs, credit scores, model outputs or real applicant data. Follow the active slice and TRD §13. Do not publish or tunnel the review service.
The owner authorizes a local feature commit and merge into codex/academic-cleanup only after the Review Records integration tests pass and a backup ref is created. This integration authorizes no push or deployment.
