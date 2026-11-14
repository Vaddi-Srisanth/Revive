# REVIVE — Technical Requirements & Architecture (TRD)

**Document ID:** REVIVE-TRD-001 | **Version:** 1.0 | **Date:** 2026-11-11  
**Status:** implementation specification, subject to science gates in [ML_RESEARCH.md](ML_RESEARCH.md).  
**Authoritative boundaries:** [PRD.md](PRD.md) owns product scope; this file owns HTTP contracts and component interfaces; [APP_FLOW.md](APP_FLOW.md) owns screens; [TESTING.md](TESTING.md) owns acceptance tests.

## 1. Technical objective and hard constraints

Ship a publicly reachable, integrated **browser frontend UI → FastAPI inference service → trusted Joblib-trained scikit-learn pipeline** application. The model is trained **offline** on Lending Club's selected US historical resolved **36-month, 2011–2014 cohort**, not in the live API. Scope remains the four connected capabilities: core risk + policy, decision stability, evidence priority, and responsible 36-month alternatives. **No chatbot, bank integration, document identity verification, speculative multi-agent digital twin, or Indian-model claim.**

The professor's instructional path, `train_model.py → saved .pkl/.joblib → FastAPI → Uvicorn → Postman`, is retained. Model-family selection (logistic baseline versus XGBoost challenger) is scientific rather than imposed by the professor's KNN churn example. Local commands, CI, API, and frontend must all use the **same** frozen feature and unit contract.

**Fixed project defaults:** historical data USD/FICO; term = **36 months** for ML scoring; illustrative nominal APR = **12%**, compounded into a monthly reducing-balance payment; illustrative affordability *review* boundary = **40%** combined obligation burden; neither figure is a lender quote or regulatory mandate. The threshold for risk classification is separately chosen during validation and must not become an automatic approval rule.

## 2. Logical architecture

```mermaid
flowchart TD
  UI[browser frontend application] -->|HTTPS JSON| API[FastAPI v1]
  API --> VALID[Pydantic / semantic validation]
  VALID --> ASSESS[Assessment orchestrator]
  ASSESS --> POLICY[Illustrative policy + EMI library]
  ASSESS --> MODEL[Trusted fitted Joblib bundle]
  ASSESS --> SUPPORT[Training-support / OOD checks]
  UI --> SCENARIO[S5 page-local scenario request]
  SCENARIO --> API
  API --> EVID[Evidence-priority service]
  API --> ALT[Alternatives service]
  EVID --> MODEL
  EVID --> SUPPORT
  ALT --> ASSESS
  API --> REPORT[Versioned response/report assembler]
  TRAIN[Offline CSV → audit → chronological split → training/calibration] -->|versioned build artifact| MODEL
```

Inference, EMI, combined debt burden and illustrative eligibility are calculated server-side. S5 constructs deterministic hypothetical requests and computes presentation differences from validated API outputs. It may display input-accounting DTI from the returned existing debt and scenario income when the request asked the backend to derive DTI; this is display-only accounting, not a second finance or inference engine. The UI never derives a risk probability or EMI and never fabricates a response during downtime. Response metadata is authoritative for model/policy version, target and disclaimer.

## 3. Stack and justified choices

| Layer | Chosen tool | Notes |
|---|---|---|
| Python | Python 3.13.3, pinned in `pyproject.toml` and CI | Same Python minor version at build and serving, recorded in manifest |
| Data/audit | pandas, numpy; chunked compressed CSV readers | Raw ~1 GB zip remains on team machine, not hosted or committed |
| Modelling | scikit-learn, XGBoost challenger; `ColumnTransformer`, `Pipeline`, `CalibratedClassifierCV` or vetted calibrated bundle | Compare measured results; don't deploy XGBoost automatically |
| Model packaging | `joblib` with immutable manifest + SHA-256 | **Never load files from untrusted input** |
| API | FastAPI, Pydantic v2, Uvicorn | OpenAPI `/docs`, typed response models |
| UI | HTML, CSS, vanilla JavaScript and Fetch | Multi-page browser application |
| Tests | pytest, FastAPI TestClient, optional Playwright browser smoke, Ruff | Unit, contract, scientific and live checks |
| Deployment | HTTPS reverse proxy, static frontend and loopback FastAPI | No need to host a training job; free tiers may sleep/change availability |
| Versions | GitHub PRs, branches, pinned lock/requirements, GitHub Actions | Four-person integration discipline |

Optional SHAP only after tested correct feature attribution and acceptable latency; avoid model import / package conflicts. Avoid database for v1; manually entered applicant state must remain volatile and must not be persisted. Separate HTML page navigation destroys ordinary JavaScript memory; the proposed privacy-aware handoff and direct-load empty state are specified in docs/s4-design.md. No applicant accounts or production data retention.

## 4. Repository layout and ownership

```text
revive/
├── docs/
│   ├── PRD.md  TRD.md  ML_RESEARCH.md  APP_FLOW.md
│   ├── IMPLEMENTATION_PLAN.md  AGENTS.md  slice-spec.md
│   ├── TESTING.md  status.md
│   └── decisions/                 # numbered ADRs if contracts change
├── backend/
│   ├── app/
│   │   ├── main.py               # FastAPI app and routers
│   │   ├── config.py             # runtime config: no secret defaults
│   │   ├── schemas.py            # API input/output models
│   │   ├── validation.py         # unit, category, dependency checks
│   │   ├── inference.py          # frozen artifact wrapper
│   │   ├── policies.py           # eligibility / review rules
│   │   ├── finance.py            # EMI, interest, debt burden
│   │   ├── support.py            # population support checks
│   │   ├── stability.py
│   │   ├── evidence.py
│   │   ├── alternatives.py
│   │   └── reports.py
│   ├── tests/
│   └── requirements.txt
├── frontend/
│   ├── index.html               # S4 Overview
│   ├── assessment.html          # S4 Loan Assessment
│   ├── results.html             # S4 Assessment Results
│   ├── stability.html           # S5 Decision Stability Lab
│   └── assets/                  # shared CSS and vanilla JavaScript
├── ml/
│   ├── audit_raw.py
│   ├── build_dataset.py
│   ├── train_model.py
│   ├── evaluate.py
│   ├── test_science.py
│   └── requirements.txt
├── artifacts/                    # trusted built artifacts, Git ignored unless approved
│   ├── revive_risk_pipeline.joblib
│   ├── model_manifest.json
│   ├── metrics.json
│   ├── data_audit.json
│   └── model_card.md
├── tests/                        # E2E/contract fixtures
├── samples/                      # explicitly synthetic inputs only
├── .github/workflows/ci.yml
├── .gitignore
├── README.md
└── .env.example
```

Filename `revive_risk_pipeline.joblib` is canonical; `.pkl` is also a Joblib-compatible extension, but do not maintain two apparently different deployable artifacts. Training artifacts can be packaged securely with deployment when size is acceptable, or downloaded from a **controlled immutable trusted release** on start. Never fetch model bytes from a user-supplied URL.

### Four-person work split (adjust only in a recorded team agreement)

1. **ML/data owner:** raw audit, feature definitions, cohort, chronological experiments, manifest, metric evidence.
2. **Backend owner:** schema, policy, finance, model integration, versioned endpoints, contract tests.
3. **Frontend/UX owner:** forms, client state, visualisation, errors, disclaimer and navigation.
4. **Integration/QA/research owner:** CI, test plan, documentation, deploy, Postman collection, synthetic demo narrative and release evidence.

Contract changes require ML + backend approval and frontend/QA notification. Only integration owner merges to `main`; no simultaneous unsynchronised edits to `schemas.py`, `model_manifest.json` or deployment configs.

## 5. Exact data and feature semantics

**11 model input columns** in this exact order:

```python
FEATURES = [
    "loan_amnt", "annual_inc", "dti", "emp_length", "home_ownership",
    "purpose", "fico_range_low", "delinq_2yrs", "revol_util",
    "inq_last_6mths", "open_acc",
]
```

- `loan_amnt`: USD, historical listed amount (may be lender-adjusted); numeric positive and inside observed-support/product constraints.
- `annual_inc`: USD/year, finite and positive.
- `dti`: **percentage points** of qualifying existing monthly obligations over monthly income; `20.0` is 20%, **not** 0.20; excludes new loan payment. Historical source convention must be documented.
- `emp_length`: source categories as observed, including true `Unknown` for absent history, **not** numeric zero.
- `home_ownership`, `purpose`: dataset categories, with `handle_unknown="ignore"` or explicit safe unknown branch and monitoring.
- `fico_range_low`: FICO lower bound from bureau, nominal 300–850 (do not invent for thin-file applicants).
- `delinq_2yrs`, `inq_last_6mths`, `open_acc`: nonnegative integer bureau counts.
- `revol_util`: percentage points, finite nonnegative; historical values may legitimately exceed 100; missingness flag + training-median imputer.
- `term_months`: request metadata **must equal 36** for model-backed evaluation; it is **not** a model input.

**Cross-field accounting convention for application scenarios:** `monthly_income = annual_inc / 12`. `existing_monthly_debt_usd` is qualifying existing monthly loan/debt payments under the chosen demonstrator convention. If entered, derive `dti = 100 × existing_monthly_debt_usd / monthly_income`. If DTI is supplied without payments, derive and store payments at the baseline, then **hold them constant** under income shocks. If both are supplied, check an explicit absolute tolerance (proposed **0.5 percentage points**) and return 422 if inconsistent; never silently pick one. Mortgage treatment can vary by source conventions and must be disclosed in UI. `emi` and `combined_burden_pct` are **policy output**, never ML DTI input. For applicants entering directly measured DTI, say that existing debt is inferred for scenario purposes.

## 6. Frozen REST API version 1 — design contract

**Base prefix:** `/api/v1`. All JSON. `Content-Type: application/json`. The frontend uses relative API paths with same-origin routing. API `/docs` supports educational Postman tests. The example responses below illustrate **structure**, not measured predictions; do not invent a numeric trained score in documentation.

### 6.1 `GET /health`

200:
```json
{"status":"ok","service":"revive-api","model_loaded":true,"model_version":"<from-manifest>","policy_version":"demo-policy-v1"}
```

If artifact unavailable, return `503` from score endpoints and show `model_loaded:false` on health; don't pretend deployment is healthy.

### 6.2 `GET /api/v1/metadata`

Returns `target_definition`, `cohort`, `supported_term_months:[36]`, `currency:"USD"`, `model_features` (exact 11), `policy_version`, `model_version`, `illustrative_apr:0.12`, `illustrative_max_burden_pct:40`, feature category vocab and numeric server-controlled limits, plus `limitations`. The frontend MUST read supported ranges/vocabulary here when available; cached fallback may render UI but must never bypass server validation.

### 6.3 Common `AssessmentRequest`

```json
{
  "term_months": 36,
  "loan_amnt": 15000,
  "annual_inc": 60000,
  "dti": 20,
  "existing_monthly_debt_usd": 1000,
  "emp_length": "5 years",
  "home_ownership": "RENT",
  "purpose": "debt_consolidation",
  "fico_range_low": 680,
  "delinq_2yrs": 0,
  "revol_util": 35,
  "inq_last_6mths": 1,
  "open_acc": 6
}
```

`existing_monthly_debt_usd` is optional; exact 11 ML fields appear at top level except `term_months`; also optional `request_id` is a random client-generated correlation identifier **without applicant name or account ID**. For incomplete-draft submissions, all evidence fields may be explicitly `null`, but **a calibrated score must be withheld** if risk-critical required fields are unavailable, unless a scientifically approved missing-input path exists. For v1, missing `emp_length` (`Unknown`) and `revol_util` (impute with missingness flag) are allowable model inputs **with visible caveats**; missing `annual_inc`, `loan_amnt`, `dti`/derivable debt, `fico_range_low`, `home_ownership`, `purpose`, `delinq_2yrs`, `inq_last_6mths`, `open_acc` means `risk.status="WITHHELD"` and evidence request, not a made-up score. A structurally invalid numeric value (e.g. negative income) is **422**, not a draft-null.

Category values and supported numeric ranges come from `model_manifest.json`, not user-edited frontend constants. `dti` could be zero; zero is not missing.

### 6.4 `POST /api/v1/assess`

**Response contract (200 even when evidence incomplete):**

```json
{
  "assessment_id": "generated-opaque-id",
  "eligibility": {
    "status": "REVIEW",
    "policy_version": "demo-policy-v1",
    "checks": [
      {"code":"AFFORDABILITY","result":"REVIEW","explanation":"Illustrative policy assessment"}
    ]
  },
  "risk": {
    "status": "WITHHELD",
    "predicted_chargeoff_probability": null,
    "risk_band": null,
    "target_definition": "historical-chargeoff-among-selected-resolved-36m-funded-loans",
    "model_version": "<from-manifest>",
    "reason_codes": ["REQUIRED_EVIDENCE_MISSING"]
  },
  "affordability": {
    "illustrative_apr": 0.12,
    "term_months": 36,
    "emi_usd": null,
    "existing_monthly_debt_usd": null,
    "combined_burden_pct": null,
    "assumptions": ["Missing amount or financial input prevents calculation"]
  },
  "evidence": {"missing_fields": ["fico_range_low"], "warnings": []},
  "next_action": "REQUEST_EVIDENCE",
  "support": {"in_distribution": null, "warnings": []},
  "limitations": ["US historical funded-loan model; no actual lender approval"]
}
```

The above is an **incomplete-input example**; for a complete, valid request, `risk.status="AVAILABLE"` and `predicted_chargeoff_probability` must be an actual float emitted by the **loaded saved model**. `eligibility.status` must be one of `PASS | REVIEW | FAIL`, with `REVIEW` when evidence is insufficient or debt burden exceeds illustrative guideline. `next_action`: `CONTINUE_REVIEW | REQUEST_EVIDENCE | REASSESS_TERMS | REFER_HUMAN`. `support.in_distribution` is **not a learned OOD probability** unless the project actually validates an OOD detector; simpler support bounds produce warnings.

**Error behaviour:** 422 `{"detail":[{"loc":...,"msg":...,"type":...}]}` (native Pydantic for shape validation; canonical custom error codes if needed); 503 `{"error":{"code":"MODEL_UNAVAILABLE","message":"..."}}`; 500 logs internal correlation ID only, no user PII in client error. If app can still serve affordability with model unavailable, do so under a separately documented 503/fallback design—do not silently change the 200 contract.

### 6.5 S5 Decision Stability through `POST /api/v1/assess`

The November 13, 2026 owner-approved S5 implementation reuses the existing
assessment contract in sections 6.3–6.4. The earlier proposed `/api/v1/stability`
batch route is **not implemented**; it remains 404. A batch adapter would require
separate justification, explicit validation and a maximum of 12 scenarios if
introduced later. The current lab compares one user-selected scenario per
submission, using the existing request-size and timeout limits and cancelling
superseded client work. There is no background scenario sweep.

The original assessment is an immutable input/response snapshot from the S4
workflow. Scenario requests have a fresh opaque `request_id`; scenario responses
remain in the lab page's memory and never replace the original assessment.

**Financial modes:**

- **Fixed existing payments (default):** anchor debt to the baseline API's
  `affordability.existing_monthly_debt_usd`. On an income change send that debt
  with `dti:null`; the unchanged backend derives model DTI. If no debt anchor is
  available, request evidence or require the user to select explicit DTI mode;
  never assume zero debt.
- **Set hypothetical DTI:** send the scenario's annual income and entered DTI
  with `existing_monthly_debt_usd:null`. The backend derives replacement monthly
  debt. This changes the hypothetical existing-obligation assumption and does
  not add another debt balance. Keep proposed EMI out of model DTI.
- **Exact preservation:** for zero numeric changes and loan-only changes retain
  the original DTI/debt pair exactly. S3 accepts a difference of up to 0.5
  percentage point between supplied sources and preserves supplied DTI; an
  unnecessary recomputation could otherwise change an unchanged model input.

Only loan amount, annual income, existing DTI and its accounting debt source may
change. The other eight model features, including null/zero evidence, and the
36-month term remain unchanged. All schema, category and support checks still
run in `/assess`. Unsupported numeric inputs retain the backend's warnings and
REVIEW semantics; unfamiliar categories or missing evidence can withhold risk.
Do not clip inputs or manufacture a supported score.

Compare validated responses from the same model/policy contract. Probability
change is `100 * (scenario_p - baseline_p)` **percentage points**; burden change
is `scenario_burden_pct - baseline_burden_pct` **percentage points**. Monetary
changes are signed differences in the relevant USD units. Compute differences
before presentation rounding. If either quantity is missing/withheld, its
comparison is unavailable, never zero. Eligibility changes describe the actual
returned policy statuses, not a classifier-based approval decision.

Controls, resets and edits invalidate hypothetical outputs and late requests.
Refresh returns to the baseline; expired/replaced/model-incompatible baselines
clear comparison state. Without a recoverable baseline, show an empty state and
link to Assessment. Manual profiles remain volatile; the exact labeled fictional
demo alone may use the existing expiring S4 session fallback. This is model
sensitivity analysis, not a causal effect, confidence interval or credit offer.

### 6.6 `POST /api/v1/evidence/priority`

**Request:**
```json
{
  "application": {"term_months":36,"loan_amnt":15000,"annual_inc":60000,"dti":20,"existing_monthly_debt_usd":1000,"emp_length":null,"home_ownership":"RENT","purpose":"debt_consolidation","fico_range_low":null,"delinq_2yrs":0,"revol_util":35,"inq_last_6mths":1,"open_acc":6},
  "max_fields": 3
}
```

`max_fields` 1–5, default 3. Returns `method:"sensitivity-ranked-v1"`, `evidence_status` (`NEEDS_EVIDENCE | SUFFICIENT | UNAVAILABLE`), `ranked_fields:[{field, priority_rank, rationale, sensitivity_metric, caveats}]`, `missing_fields`, `requirements`. A priority-ranked field **must actually be missing**. If method cannot run due to lack of fitted conditional distributions, return `UNAVAILABLE` / explicit fallback `required-field-order` **without presenting it as measured priority**. Do not fabricate likelihoods, certainty or missing documentary requirements not grounded in collected fields. Performance: cap simulated candidate values and calls; train-only reference distributions and deterministic seed.

### 6.7 `POST /api/v1/alternatives`

**Request:**
```json
{
  "application": {"term_months":36,"loan_amnt":15000,"annual_inc":60000,"dti":20,"existing_monthly_debt_usd":1000,"emp_length":"5 years","home_ownership":"RENT","purpose":"debt_consolidation","fico_range_low":680,"delinq_2yrs":0,"revol_util":35,"inq_last_6mths":1,"open_acc":6},
  "minimum_financing_need_usd": 9000,
  "max_candidates": 5
}
```

Server generates bounded candidates, e.g. original request and `90%, 80%, 70%, 60%` as eligible after min financing need and support filtering. Do not permit values above original requested amount in v1; cap `max_candidates` 1–8; no $0 candidate. Every returned item has `loan_amnt`, `term_months:36`, `illustrative_apr:0.12`, `emi_usd`, `total_interest_usd`, `total_repaid_usd`, `combined_burden_pct|null`, `eligibility_status`, `model_risk_probability|null`, `risk_status`, `within_model_support`, `tradeoffs`, `warnings`. Include `requested_option` separately, `feasible_candidates`, and `no_feasible_option:bool`. **Feasible** means satisfies configured constraints and minimum need; it does **not** mean actual approval. Risks are merely what-if model outputs, not guaranteed effect of reducing loan amount. 24-/60-month EMI-only examples, if P2 implemented, must be in a **separate** field with `model_risk_probability:null`.

### 6.8 `GET /api/v1/report/{assessment_id}` (P2 only)

Not required for first deployment. V1 reports can be downloaded **client-side from the latest verified assessment response**, avoiding a database and storage of applicant data. Do **not** promise a lookup endpoint without persistent backing store.

## 7. Finance and eligibility engine

**Finance:** `monthly_rate = nominal_apr / 12`; for principal `P > 0`, months `n > 0`, EMI `P*r / (1 - (1+r)**(-n))` if r > 0, else `P/n`. `total_repaid = EMI*n`; `total_interest = total_repaid-P`; compute using full precision, round **display only** to cents, avoid rounding intermediate EMI. Validate invariants (`EMI > 0`, interest ≥ 0 for nonnegative rates, monthly decline in outstanding balance, zero-interest case). Fees/insurance/taxes not included.

**Policy `demo-policy-v1`:** 36-month USD loan; amount within configured product and observed-support bounds from **development** data; income >0; internal consistency; if incomplete/contradictory evidence ⇒ `REVIEW`; combined burden >40% ⇒ `REVIEW` plus alternatives; out-of-support ⇒ warning plus `REVIEW`/withhold, not blind score; hard `FAIL` only when a clearly configured demonstrator product condition is violated (not because of ML score). Record applied rules in `eligibility.checks` with `PASS|REVIEW|FAIL|SKIPPED` and clear rationale. No RBI/universal threshold claims.

**Policy vs classifier:** `risk_band` threshold(s), if present, are chosen only on validation data and have no automatic `APPROVE` mapping. Human must interpret model results. No protected-group targeting or personalised predatory pricing.

## 8. ML build → backend binding

1. **Audit** data quality/cohort; save `data_audit.json` (including exact filtering counts and hashes); do not read entire 2.2M-row CSV into memory when not needed.
2. **Split** by `issue_d` year, fit preprocessing **only within development folds**. Calibration uses proper holdout/CV; 2014 held out entirely.
3. **Train** dummy/prevalence, logistic regression, XGBoost; record actual comparisons with denominators. Select on predeclared evaluation criteria; do not auto-declare XGBoost superior.
4. **Package** trusted fully fitted preprocessor+model+calibrator in one loadable bundle or one explicit trusted manifest + list of saved parts. `predict_proba(X)[:, class_1_index]` always uses class mapping verified in manifest.
5. **Manifest** lists 11 field order, category vocab, unit definitions, valid training support ranges, cohort/target, versions, hash, performance-report URI, selected threshold (if any), date and source lineage. App startup checks model SHA-256 and manifest schema; FAIL CLOSED on mismatch.
6. **API** caches one artifact in process on startup; never retrains during API requests; thread concurrency/performance measured; CPU inference may be used for hackathon scale.
7. **Explanation** initially provide raw policy reasons and evidence warnings, not falsely attribute to ML; later add tested model explanation without implying causality.

## 9. Validation, error handling, performance and observability

**Request limits:** `application/json` only, payload ≤64 KB. S5 submits one scenario through `/assess` at a time and cancels superseded client requests; no batch stability route exists. A future batch route must cap at 12 scenarios; planned alternatives cap at 8 and evidence requests at 5. Return typed errors on invalid payload. Rate limiting at host/proxy if supported; no unattended online model updates.

**Expected latency budgets (targets, not claims):** `/assess` (including each S5 scenario) median <1 s, P95 <3 s warm; a future `/stability` batch adapter would target P95 <5 s for at most 12 scenarios; evidence ranking P95 <8 s for a capped set. These are budgets to measure on actual hosting and may be revised. Cold starts reported separately and never hidden.

**Logging:** request correlation ID, endpoint, duration, status, server and model version; **never log full applicant request, precise income/FICO or unmasked personal financial profile by default**. Demo loads synthetic/non-identifying cases. Retain no user inputs on server in v1. If adding telemetry later, obtain appropriate notices/consent and retention rules.

**CORS:** Prefer same-origin HTTPS routing. For split origins, allow only the approved frontend origins and the required methods and headers. See docs/s3.5-hosting.md.

**Failures:** 422 invalid fields; 503 model unavailable; timeout/network failure shown by UI with retry, no fabricated score; missing evidence yields 200 with `risk.WITHHELD`; OOD yields structured warnings and possibly withheld score per policy. Tests cover every case.

## 10. Deployment and environment

**Backend hosting:** Install both backend/requirements.txt and ml/requirements.txt. Provision the pinned files and use loopback Uvicorn behind the HTTPS proxy as described in docs/s3.5-hosting.md.

**Frontend:** Serve the static HTML pages and assets. Use relative API URLs behind a same-origin reverse proxy. Public browser configuration contains no secrets.

**Local startup (after files exist):**
```bash
python -m venv .venv
# activate venv using OS-specific command
pip install -r backend/requirements.txt -r ml/requirements.txt
uvicorn backend.app.main:app --host 127.0.0.1 --reload
# S4 browser integration requires the same-origin proxy described in docs/s3.5-hosting.md
```

**Postman:** use a base URL environment and synthetic requests for the implemented `/health`, `/api/v1/metadata` and `/api/v1/assess` routes, including S5 hypothetical inputs, invalid input and missing evidence. Do not claim future stability-batch, evidence or alternative routes work before implementation. Any collection under `tests/postman/` must use synthetic-only values.

## 11. Security, ethical scope and scientific boundaries

1. No names, PAN/Aadhaar, bank statements or live applicant identity details collected in v1. No real lender decisions.
2. Model only trained and evaluated for **historical US funded 36-month resolved loans**, not the rejected population. No INR/CIBIL relabelling.
3. Rejected-file statuses **are not default labels**; selection bias disclosure required.
4. Fixed 12% rate and 40% review threshold are demonstrator assumptions; no real price/qualification claim.
5. Synthetic case fixtures always labelled. Model scores never hard-coded or editorially overwritten.
6. Use immutable `model_version`, `policy_version`, `schema_version` for auditable responses.
7. Human review for incomplete, inconsistent, non-supported scenarios and all real deployment possibilities.
8. No model/policy release without `TESTING.md` scientific gates and signed status entry.

## 12. Engineering acceptance checklist

- [ ] `GET /health` truthfully reflects model availability; `/docs` renders documented schemas.
- [ ] `POST /assess` responds to valid synthetic input using real frozen artifact and independent policy checks.
- [ ] Missing critical data withholds model score rather than inventing defaults; permitted `emp_length`/`revol_util` missingness is labelled.
- [ ] `annual_inc` and DTI dependency invariant verified; EMI and combined burden are distinct outputs.
- [ ] All feature names/order/units match model manifest; input term restricted to 36 for risk model.
- [ ] Stability, evidence, alternatives share the same service and policy methods; no duplicate informal formulas in UI.
- [ ] Error response, scenario caps and invalid-input handling tested.
- [ ] Public UI connects to the actual public API; cold start and server down are handled visibly.
- [ ] Model source is trusted; no `.env`, raw training data, sensitive traces or private applicant information committed.
- [ ] [TESTING.md](TESTING.md) gates pass and [status.md](status.md) includes evidence; no unsupported claim of production readiness.

### S3 local documentation configuration

The three business routes remain GET /health, GET /api/v1/metadata, and
POST /api/v1/assess. Set REVIVE_DEV_DOCS=1 explicitly for local Swagger UI
at /docs and the schema at /openapi.json. These auxiliary routes default
to disabled and must stay disabled for public deployment. This opt-in
satisfies the local OpenAPI documentation check in section 12.

## Faculty submission roadmap

Deadline: November 21, 2026. The submission requires a verifiable Kaggle Models URL and version. The live prediction API URL is separate. See docs/s3.5-academic.md.

S4 uses HTML, CSS and vanilla JavaScript. Fetch calls the existing S3 endpoints. Use DOM updates and event listeners, and serve pages over HTTP locally or HTTPS for release. See docs/s3.5-hosting.md for the same-origin plan and loader provisioning.
