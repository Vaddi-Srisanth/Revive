# REVIVE — Technical Requirements & Architecture (TRD)

**Document ID:** REVIVE-TRD-001 | **Version:** 1.0 | **Date:** 2026-11-11  
**Status:** S0–S8 accepted through `68979427f12d96189f8e894b8e326def08057633`; owner-approved academic cleanup is active on `codex/academic-cleanup`. One local entry point and clearer source organization preserve the frozen contracts and isolated research. Evidence belongs in status.md; public hosting remains a separate gate in [future hosting](docs/FUTURE_HOSTING.md).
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
  EVID --> VALID
  EVID --> POLICY
  EVID --> SUPPORT
  ALT --> VALID
  ALT --> POLICY
  ALT --> SUPPORT
  UI --> REPORT[Client report from genuine current available sections]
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
| Local serving / future hosting | One local ASGI app serves exact frontend allowlist and FastAPI on loopback; HTTPS only after separate hosting approval | Exact Python 3.13.3, trusted private bundle; no cloud/container prerequisite |
| Versions | GitHub PRs, branches, pinned lock/requirements, GitHub Actions | Four-person integration discipline |

Optional SHAP only after tested correct feature attribution and acceptable latency; avoid model import / package conflicts. Avoid database for v1; manually entered applicant state must remain volatile and must not be persisted. Separate HTML page navigation destroys ordinary JavaScript memory; the proposed privacy-aware handoff and direct-load empty state are specified in docs/s4-design.md. No applicant accounts or production data retention.

## 4. Repository layout and ownership

```text
REVIVE/
├── backend/app/
│   ├── main.py                  # startup and trusted-model readiness
│   ├── api_routes.py            # health, metadata and business routes
│   ├── schemas.py               # unchanged strict API contracts
│   ├── model_loading.py         # verified frozen bundle and class mapping
│   ├── input_validation.py      # evidence preparation/support checks
│   ├── loan_affordability.py    # precise EMI, DTI, burden and cost helpers
│   ├── eligibility_policy.py    # separate illustrative policy
│   ├── evidence_priority.py     # deterministic operational findings
│   ├── loan_alternatives.py     # supported smaller-amount comparisons
│   └── web_app.py               # exact frontend routes and safe headers
├── backend/tests/
├── frontend/                    # six HTML pages + CSS/fonts/vanilla JS
├── machine_learning/                          # frozen S2 methodology + isolated S9 research
├── local_execution/run_app.py           # one local UI/API entry point
├── data/samples/applicant_a.json     # fictional readiness/demo request
├── tests/frontend/              # component and contract regression
├── tests/postman/revive-local.postman_collection.json
├── docs/                        # walkthrough, design/HOD/archives
├── requirements.txt             # includes unchanged backend + ML pins
└── README.md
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
never replace the original assessment. S7 adds only a bounded current-context
volatile section handoff of a genuine comparison for reporting; controls stay
page-local and no hypothetical profile/result is durably serialized.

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

### 6.6 `POST /api/v1/evidence/priority` — S6

This additive route centralizes deterministic evidence policy without changing
`AssessmentRequest`, `AssessmentResponse` or S3–S5 inference behavior. It uses
new strict `EvidenceReviewRequest` / `EvidenceReviewResponse` models. The old
unrouted S0 sensitivity-ranking proposal and its placeholder schemas are not the
implemented S6 wire contract. No model prediction or candidate completion is run
by this endpoint.

**Request:** one existing application, current model/policy context and opaque
correlation references. `application` is the exact section 6.3 AssessmentRequest;
the example below is structural, not a measured prediction or rank.

```json
{
  "application": {"term_months":36,"loan_amnt":15000,"annual_inc":60000,"dti":20,"existing_monthly_debt_usd":1000,"emp_length":"5 years","home_ownership":"RENT","purpose":"debt_consolidation","fico_range_low":null,"delinq_2yrs":0,"revol_util":35,"inq_last_6mths":1,"open_acc":6},
  "assessment_id": null,
  "expected_model_version": "<current-metadata-model-version>",
  "expected_policy_version": "demo-policy-v1",
  "request_id": "opaque-review-reference"
}
```

`assessment_id` is the original workflow assessment ID when available and null
for a valid typed draft. It is echoed for client correlation, not stored or
looked up on the server. The client must also recheck its own immutable source
snapshot before accepting a response. `request_id` is a fresh nonsensitive
reference. Both references, when present, are 8–128 ASCII letters/digits/hyphens;
version text is nonblank and bounded to 128 characters. Manual drafts remain
volatile. A review of a draft is explicitly unscored and never replaces an
actual assessment.

**Successful response fields:**

| Field | Contract / meaning |
|---|---|
| `schema_version` | `1.0.0` |
| `method` / `evidence_policy_version` | `decision-impact-policy-v1` / `evidence-impact-v1`; transparent rules |
| `model_version` / `assessment_policy_version` | Exact current context; echoed assessment/request IDs bind the client response |
| `prediction_not_run` | Always `true`; this route does not emit a probability |
| `evidence_status` | `SUFFICIENT | NEEDS_EVIDENCE | NEEDS_REVIEW | INFORMATIONAL` |
| `risk_evidence_status` | `READY | WITHHELD`; READY means required evidence and categories permit assessment, not that inference succeeded or ran |
| `affordability_status` | `COMPLETE | INCOMPLETE` from the existing finance dependencies |
| `eligibility_status` | Existing illustrative `PASS | REVIEW | FAIL` enum, independent of any classifier probability |
| `emi_available` / `combined_burden_available` | Booleans from the existing policy/finance calculation |
| `required_evidence_total` / `required_evidence_present` | 9 and 0–9 normalized required-input presence; not authenticity, accuracy or model-support validation |
| `missing_fields` | At most 9 unique required feature keys after existing derivation |
| `items` | At most 24 actual findings in contiguous one-based priority order |
| `requirements` / `limitations` | At most 8 explanatory strings each; no empirical acquisition claim |

Each item contains `field`, `evidence_name`, `issue_code`, `issue`,
`priority`, `priority_rank`, `reason`, `affected_outputs`, `next_action`,
`source` and `correction_field`. Each affected-output object is
`{output, effect}`, with output
`HISTORICAL_RISK | EMI | COMBINED_BURDEN | ILLUSTRATIVE_ELIGIBILITY` and effect
`WITHHELD | UNAVAILABLE | REVIEW | CAVEAT`. No numeric feature-importance,
uncertainty-reduction, confidence or probability-impact field is generated.

**Policy order:** `BLOCKING` before `REVIEW` before `INFORMATIONAL`.
Within a tier, more currently unavailable financial outputs (EMI and combined
burden) come first, then canonical MODEL_FEATURES order, then issue code.
The combined-burden policy finding follows the 11 model fields for tie-breaking.
Its correction field is `loan_amnt`, with the evidence name Combined debt burden;
it is a policy finding, not a separate missing model feature.
This is an explicit dependency/correction policy, not arbitrary learned weights.

**Actual issue classes and provenance:**

- Missing normalized loan/income/DTI evidence:
  `MISSING_FINANCIAL_EVIDENCE`, blocking; name exactly which finance outputs are
  unavailable, historical risk withheld and illustrative eligibility under review.
  Missing DTI/debt is one dependency finding; link to the existing debt-source
  control and reuse a supplied source when income makes it derivable. Never
  request or guess a second debt amount unnecessarily.
- Other missing required inputs: `MISSING_REQUIRED_EVIDENCE`, blocking risk and
  requiring illustrative evidence review. Source: `evidence-completeness`.
- `UNSUPPORTED_CATEGORY`: blocking risk evidence under the existing support
  rule. `OUTSIDE_OBSERVED_RANGE`: nonblocking model-support caution and policy
  review, without clipping or automatically withholding numeric input.
  Source: `model-support`.
- `AFFORDABILITY_REVIEW`: known combined burden exceeds the illustrative 40%
  guideline. This is policy review, not an invented missing-evidence gap.
  Source: `affordability-policy`.
- `EMPLOYMENT_UNKNOWN` and `UTILISATION_IMPUTED`: supported optional
  preprocessing caveats, informational. Source: `evidence-completeness`.

`SUFFICIENT` has no unresolved finding. Optional caveats alone yield
`INFORMATIONAL`; numeric-support/policy findings yield `NEEDS_REVIEW`;
blocking findings yield `NEEDS_EVIDENCE`. Known zeroes remain known. Missing
evidence never means high risk, and supplying it never guarantees approval.

**Bounds and failures:** JSON only (415 otherwise), 64KiB body (413 when exceeded),
strict extra-field/type/finite/range and existing debt consistency validation
(422), and bounded findings. Invalid values are not converted into successful
null drafts or scored predictions. Unavailable trusted model/support returns 503;
it is not a successful `UNAVAILABLE` response enum. Stale expected model/policy
returns 409 `EVIDENCE_CONTEXT_CHANGED`. Interrupted bodies return 400. The route
stores no applicant data, makes no model calls and samples no candidate values.
S7 may hand off a genuine current evidence response through bounded volatile
workspace memory for reporting; it does not broaden durable storage or imply
that an uncomputed/stale evidence section is available.
The browser handles timeout/network/malformed/version failures with retry or
correction guidance and invalidates late work after source/context changes.

### 6.7 `POST /api/v1/alternatives` — S7 finance-only comparison

This bounded additive endpoint uses `AmountComparisonRequest`,
`AmountComparisonDelta`, `AmountComparisonOption` and
`AmountComparisonResponse`. The original unrouted S0 AlternativesRequest /
AlternativesResponse proposal is preserved as a placeholder, not the new S7 wire
contract. Existing S3–S6 request/response semantics remain unchanged.

**Request:** the same strict application plus a required explicit positive
`minimum_financing_need_usd`, optional `max_candidates` from 1–3 (default 3),
optional original `assessment_id`, current `expected_model_version` and
`expected_policy_version`, and a fresh opaque `request_id`. Correlation/version
reference limits match S6. The declared minimum cannot exceed a known requested
amount. Unknown original amount is an incomplete comparison, never a guessed
amount. Context/version and body/type/finite/debt-consistency checks still apply.

```json
{
  "application": {"term_months":36,"loan_amnt":15000,"annual_inc":60000,"dti":20,"existing_monthly_debt_usd":1000,"emp_length":"5 years","home_ownership":"RENT","purpose":"debt_consolidation","fico_range_low":680,"delinq_2yrs":0,"revol_util":35,"inq_last_6mths":1,"open_acc":6},
  "minimum_financing_need_usd": 9000,
  "max_candidates": 3,
  "assessment_id": null,
  "expected_model_version": "<current-metadata-model-version>",
  "expected_policy_version": "demo-policy-v1",
  "request_id": "opaque-comparison-reference"
}
```

This JSON is a structural fictional input example, not a prediction or offer.

**Deterministic selection:** generate 90% and 80% of the original requested amount,
rounding down to cents, plus the greater of declared minimum and observed loan-
amount minimum rounded up to cents. Remove duplicates; retain only positive,
cent-denominated amounts inside the trusted observed amount bounds, at/above
declared need and strictly below the original. Sort largest first and return
at most the requested bound (never more than 3). If none qualifies, explain why;
do not return zero or silently lower the stated need. Do not imply this bounded
comparison set is a financially optimal search or lender-approved product.

**Response:** schema 1.0.0, method `bounded-smaller-amounts-v1`, alternatives
policy `amount-comparison-v1`, current model/assessment-policy versions, echoed
assessment/request references, stated minimum, requested candidate bound, one
`baseline` original option, up to three `alternatives`, `no_valid_alternatives`
and bounded `reasons`, `assumptions` and `limitations` (at most 8 each).
`prediction_not_run:true` and `risk_comparison_status:NOT_COMPUTED` explicitly
mean no candidate model inference; there are no alternative probability fields.
Original historical risk, including genuine WITHHELD, stays in the original
assessment. NOT_COMPUTED is not a fabricated WITHHELD prediction.

Each option includes:
- Stable `option_id`, descriptive `label`, `loan_amnt`, fixed `term_months:36`
  and `illustrative_apr:0.12`.
- Shared-helper `emi_usd`, `existing_monthly_debt_usd`,
  `combined_burden_pct`, `total_interest_usd` and `total_repaid_usd`, nullable
  only where their actual financial inputs are unavailable.
- Full existing `eligibility` status/policy/checks, `loan_amount_supported`,
  actual `missing_fields`, `support_warnings`, assumptions and tradeoffs.
- A `delta` object with `loan_amnt_usd`, `emi_usd`,
  `combined_burden_pp`, `total_interest_usd`, `total_repaid_usd`: scenario
  minus baseline before display rounding. Payment differences are USD/month;
  burden differences are percentage points. Unavailable differences remain null.
- `policy_changed`, computed from actual original/alternative policy statuses;
  the original has false and zero available deltas against itself.

The baseline retains all original inputs. Generated options change only loan
amount; original income, DTI/debt source, bureau/category facts, nulls and valid
zeroes remain unchanged. Use existing preparation, support, affordability and
precise cost helpers. Add existing required-evidence/support checks consistently;
no duplicate JavaScript finance or policy rules. The fixed 36 months, 12% nominal
annual reducing balance, excluded fees and 40% illustrative review guideline are
not new product prices or guaranteed approval criteria. The APR is an assumption,
not a lender quotation. Less borrowing supplies less financing, an explicit tradeoff.

**Availability:** `comparison_status` is AVAILABLE when financial evidence is
complete and at least one smaller supported option exists; INCOMPLETE when
combined burden is unavailable (even if valid partial EMI/cost rows exist); or
NO_VALID_ALTERNATIVES for a complete-finance empty comparison set.
`no_valid_alternatives` exactly reflects an empty alternative list. Missing
income/debt/amount never becomes zero; partial rows and their REVIEW status are
clearly nonrecommendations. Missing FICO may withhold the original model score
while known finance still permits calculations. Numeric/non-amount support
cautions remain explicit; staying in amount bounds alone does not establish
full applicability to a current applicant.

**Bounds/failures:** strict one-application JSON, 64KiB input, maximum 3 alternatives,
fixed context/reference limits and bounded response lists. Invalid types,
nonfinite/nonpositive need, need above known original amount, debt inconsistency
or invalid calculation range remain 422. Missing/malformed trusted model support
is 503; expected model/policy mismatch is 409 `ALTERNATIVES_CONTEXT_CHANGED`.
Content-type/body/interruption handling follows existing 415/413/400 behavior.
No route stores applicant data, fits a model or runs candidate predictions.

### 6.8 Decision Report — client assembly and browser printing

`report.html` is a real client page, not a database-backed report lookup service.
The earlier `GET /api/v1/report/{assessment_id}` proposal remains unimplemented;
no persistent backend store or lookup URL is promised. S7 uses browser
Print / Save as PDF and a print stylesheet, not an external exporter or PDF library.

The report uses the actual current original submitted input/assessment, date/model
identification, original risk or WITHHELD, illustrative policy/checks, EMI/burden,
and genuinely available current S6 evidence, S5 sensitivity and S7 alternatives.
Preserve per-section source timestamps/context, assumptions, historical US
funded/resolved 36-month limitations, noncausal caveats and demo-only scope. No
new model output, audit certification, loan approval or uncomputed result appears.
Missing, expired, unavailable or stale sections are explicitly identified.

A bounded volatile worker section handoff may carry genuine computed sections
across full HTML navigation for the current original/draft and model/policy
context. Keep only the latest evidence, sensitivity and alternatives section,
each at most 64KiB, subject to the original 15-minute workspace lease and section
freshness. Ordinary page variables alone cannot do this. It must not overwrite
the original, become an unbounded history, leak across workspaces or serialize
manual/hypothetical sections into durable storage. The exact-fictional session
fallback remains limited to its original approved workflow data; section loss
under unsupported/terminated worker recovery is an honest missing state. Source
edit/replacement/reset/expiry, changed context and stale asynchronous completions
must invalidate/report unavailable sections rather than claim a successful restore.
When the backend is offline, genuine previously verified output retains its
original timestamp and an explicit offline status; it is not newly checked.

Printing is user-initiated through an accessible control. The print stylesheet
removes navigation/actions and preserves readable original/results/evidence/
comparison tables, section availability messages, limitations and suitable page
breaks. Printing rechecks original identity and expiry. Verify the real browser
print action and preview with fictional input;
review screenshots/generated PDFs remain outside tracked files. Nothing is
automatically transmitted to an external service or saved to a report database.

### 6.9 `GET /readyz` and academic local serving

`backend.app.web_app:create_web_app` serves only the six exact HTML pages and
approved assets alongside the existing FastAPI business routes. It preserves
`/health` and S3–S7 response semantics. `GET /readyz` returns
`200 {"status":"ready"}` only after trusted startup loading succeeds, otherwise
`503 {"status":"unavailable"}`. It does not expose private paths or replace
existing health behavior.

The single entry point is `python local_execution/run_app.py`, defaulting to loopback
`http://127.0.0.1:8000`. The same origin serves frontend and API; JavaScript uses
relative allowlisted API paths. There is no deployment-mode text file, dynamic
hosted-origin configuration, second frontend server or new model loader. Existing
SHA-256, manifest, runtime and fictional startup checks guard the trusted frozen
bundle before inference. Private artifacts are never static assets.

Only approved frontend files are routable, with path/symlink escape protection;
there is no repository-root static mount. Preserve safe headers/cache behavior,
quiet access logs and existing bounded JSON/body/candidate checks. Development
API documentation remains local opt-in, not a public release requirement.
Optional future HTTPS hosting and publication require separate approval; see
[future hosting](docs/FUTURE_HOSTING.md). Historical S8 deployment instructions
remain explicitly archived, not current startup commands.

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

**Request limits:** `application/json` only, payload ≤64 KB. S5 submits one scenario through `/assess` at a time and cancels superseded client requests; no batch stability route exists. S6 reviews one validated application with at most 24 findings, no candidate draws and no model calls. S7 compares one original plus at most three supported smaller amounts with no candidate inference. A future batch route must cap at 12 scenarios. Return typed errors on invalid payload. Rate limiting at host/proxy if supported; no unattended online model updates.

**Expected latency budgets (targets, not claims):** `/assess` (including each S5 scenario) median <1 s, P95 <3 s warm; a future `/stability` batch adapter would target P95 <5 s for at most 12 scenarios; S6 evidence rules target P95 <8 s for one bounded request. These are budgets to measure on actual hosting and may be revised. Cold starts reported separately and never hidden.

**Logging:** request correlation ID, endpoint, duration, status, server and model version; **never log full applicant request, precise income/FICO or unmasked personal financial profile by default**. Demo loads synthetic/non-identifying cases. Retain no user inputs on server in v1. If adding telemetry later, obtain appropriate notices/consent and retention rules.

**CORS:** Prefer same-origin HTTPS routing. For split origins, allow only the approved frontend origins and the required methods and headers. See docs/s3.5-hosting.md.

**Failures:** 422 invalid fields; 503 model unavailable; timeout/network failure shown by UI with retry, no fabricated score; missing evidence yields 200 with `risk.WITHHELD`; OOD yields structured warnings and possibly withheld score per policy. Tests cover every case.

## 10. Native local setup and optional hosting

Use normal Python 3.13.3. On macOS, run
`python3.13 local_execution/setup_local.py`; on Windows, run
`py -3.13 local_execution/setup_local.py`. The owner separately supplies
`REVIVE_PRIVATE_MODEL.zip`, copied beside README or selected by `--bundle PATH`.
Setup creates native `.venv-revive`, installs root `requirements.txt`, and imports
only the approved three serving files after independent pinned SHA-256 checks.
It does not deserialize supplied bytes, train or upload.
`--check` verifies existing setup without installation. Pulling source alone does
not include the private model and must not be represented as prediction-ready.

`python local_execution/run_app.py` remains the single application entry point (use the
platform Python prefix above when needed). It automatically uses `.venv-revive`
and serves `http://127.0.0.1:8000/` with the existing API. See README for simple
copy/setup/run instructions and the ordered local Postman collection. There is
no frontend build, cloud prerequisite or mode file.

Core package versions remain pinned. Because the official CPU distribution does
not provide a macOS wheel, macOS uses `xgboost==3.2.0`; Windows/Linux use
`xgboost-cpu==3.2.0`. Runtime metadata reports the actually installed distribution.
Only this same-version Darwin distribution-name compatibility is accepted; all
other model/manifest/audit hashes, runtime and feature/class checks remain strict.
XGBoost itself is imported only by its optional training branch; normal frozen
Logistic startup does not require its OpenMP/native runtime prerequisites.

Do not place model bytes in frontend assets, source, logs or URL parameters.
Public HTTPS hosting, private provision transfer, source visibility and Kaggle
publication remain separate owner gates in [future hosting](docs/FUTURE_HOSTING.md).
Kaggle is model provenance, not a prediction endpoint. Historical hosting records
remain in `docs/archive/`; current source-push approval does not approve hosting.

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

The original S3 business routes are GET /health, GET /api/v1/metadata, and
POST /api/v1/assess; additive S6/S7 routes are specified above. Set
REVIVE_DEV_DOCS=1 explicitly for local Swagger UI
at /docs and the schema at /openapi.json. These auxiliary routes default
to disabled and must stay disabled for public deployment. This opt-in
satisfies the local OpenAPI documentation check in section 12.

## Faculty submission roadmap

Deadline: November 21, 2026. The submission requires a verifiable Kaggle Models URL and version. The live prediction API URL is separate. See docs/s3.5-academic.md.

S4 uses HTML, CSS and vanilla JavaScript. Fetch calls the existing S3 endpoints. Use DOM updates and event listeners, and serve pages over HTTP locally or HTTPS for release. See docs/s3.5-hosting.md for the same-origin plan and loader provisioning.


## 13. Local fictional Review Records — November 20, 2026

The database restriction in §3 governs the original inference and assessment flow. The owner-approved separate Review Records app uses 127.0.0.1:8001 and MySQL on 127.0.0.1:3307. The port-8000 app registers no review routes, and MySQL never gates health, readiness, inference or the original six pages.

All review APIs require a generated local bearer token. Reject public Hosts, cross-origin browser requests and forwarded requests. Do not bind the review service to non-loopback or configure an ngrok tunnel to it. The app SQL user has SELECT, INSERT, UPDATE and DELETE on the review table alone. All JSON writes have size and field bounds. UTC timestamps are stored and transmitted without an offset. Input and response schemas omit credit scores, financial fields, assessment references and risk outputs.

| Method and path | Behavior |
| --- | --- |
| POST /api/v1/review-records | Validated fictional label and optional notes. Return HTTP 201 with server-generated UUID and OPEN workflow. |
| GET /api/v1/review-records | Bounded list ordered by newest creation time, with limit 1–50 and offset 0–10000. |
| GET /api/v1/review-records/{id} | Return record or HTTP 404. |
| PATCH /api/v1/review-records/{id} | Edit any supplied label, notes or workflow fields. Transition between OPEN and IN_REVIEW, or IN_REVIEW and CLOSED. Same status permits note edits. Invalid transitions return HTTP 409. |
| DELETE /api/v1/review-records/{id} | Delete the selected record and return HTTP 204, or HTTP 404 for an unknown UUID. |

Typed validation errors use HTTP 422. Missing or invalid credentials use HTTP 401. Database errors return HTTP 503 with a fixed message. See [local setup and faculty walkthrough](docs/REVIEW_RECORDS.md).
