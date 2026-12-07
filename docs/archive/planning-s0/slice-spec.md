> Historical S0 planning snapshot, retained for provenance. It is not current agent/application guidance. Follow [root AGENTS](../../../AGENTS.md), [current status](../../../status.md) and [active slice](../../../slice-spec.md).

# REVIVE — ACTIVE SLICE SPECIFICATION

**Document ID:** REVIVE-SLICE-001 | **Version:** 1.0 | **Date:** 2026-11-11  
**Active slice:** **S0 — Repo, contract, finance primitives, test harness**  
**State:** **NOT STARTED — READY FOR TEAM APPROVAL**  
**Slice owner:** Integration owner (to be named); backend+ML review required.  
**Implementation plan:** [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md). **No coding is represented as completed by this document.**

## 1. One-sentence objective

Create a small clean Python repository skeleton that understands REVIVE's **11 feature names, USD percentage-point units, 36-month term, 12% illustrative reducing-balance EMI, API data shapes and synthetic demo fixture**—without yet pretending to have trained a model or deployed a functioning inference service.

## 2. Why S0 is the first slice

The team is four people, many learning ML deployment from the professor's KNN tutorial. Without a frozen request/response contract, ML and frontend developers can make incompatible choices about DTI (20 versus 0.2), new-loan EMI, missing FICO, model file names and API paths. S0 gives them **one tested interface** before larger components begin.

## 3. Scope IN

1. Initialise project tree from `TRD.md` with `backend/`, `frontend/`, `ml/`, `tests/`, `samples/`, `docs/`, `.gitignore`, `.env.example`, `README.md` and GitHub Actions CI.
2. Commit all nine planning docs under `docs/` (preserve content; review contract conflicts instead of silently editing assumptions).
3. Pin the approved Python 3.13.3 runtime, Pydantic 2, FastAPI and pytest baseline, install instructions for Windows; basic Ruff lint configuration.
4. Define Pydantic input data models in `backend/app/schemas.py` for `AssessmentRequest`, `StabilityRequest`, `EvidencePriorityRequest`, `AlternativesRequest`, and output enum/types according to `TRD.md` (route handlers **not** required yet).
5. Implement `backend/app/finance.py` as pure functions: `monthly_emi`, `total_repaid`, `total_interest`, `model_dti_pct`, `existing_monthly_debt_from_dti`, `combined_burden_pct`; full-precision arithmetic and explicit parameter validation.
6. Validate application dependence: positive finite income and principal if present, nonnegative existing monthly debt and counts, FICO range 300–850 when known; `term_months=36` for model requests; DTI percentage-point representation; mismatch between supplied debt and DTI >0.5pp error; `null` unknown support, no inventing a FICO.
7. Add `samples/applicant_a.json` with fictional documented values only (from `APP_FLOW.md`), and a second incomplete sample where FICO is `null`.
8. Tests for finance arithmetic, zero-interest branch, annual-income→DTI conversions, 36-month constraint, null-vs-zero, conflicting DTI/debt and Pydantic category string handling; CI runs on synthetic fixtures with **no Kaggle archive**.
9. Update README with start/test steps and how to interpret `dti=20`, `annual_inc=60000`, `existing_monthly_debt_usd=1000`, `term_months=36`; no model/demo accuracy claim.

## 4. Scope OUT — do not implement these in S0

- Reading the full Kaggle raw dataset or training/logging an XGBoost model (S1/S2).
- Loading/saving fake `revive_risk_pipeline.joblib` artifacts, hardcoded loan-risk outputs or fabricated calibration metrics.
- Claiming the API `/assess` is working before a trained model has been packaged (S3).
- Streamlit app screens, public deployment, live Render API (S4).
- Decision Stability engine (S5), Evidence Priority ranking (S6), Alternatives endpoint/report (S7).
- Auth, bank upload, credit bureau connections, Indian INR/CIBIL conversions, chatbot, causal model, digital twin, temporal model, React, nonessential DB.

## 5. Exact sample values and invariant expectations

**Canonical fictional test case** (all amounts USD unless otherwise shown):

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

**Mathematical assertions:**

- $60,000 annual income ⇒ $5,000 monthly income.
- $1,000 existing monthly obligations ⇒ `dti=20` in percentage points.
- 12% nominal annual rate, 36 months, $15,000 principal ⇒ monthly reducing-balance payment approximately **$498.21** (compute full-precision in tests, compare with tolerance to independently verified formula; this is **not** predicted credit risk).
- Combined debt burden approximately `(1000 + EMI)/5000 × 100 ≈ 29.96%` under the illustrated convention.
- At −10% income, hold existing obligations fixed ⇒ $54,000/year, $4,500/month, new `dti ≈ 22.222...` and new combined burden recalculated.
- `dti=0` is valid for $0 existing debt, but missing `dti` is `None`, not 0.
- `fico_range_low=null` stays unknown and must not be imputed to 680 just because the synthetic example has that value.
- Negative income, loan amount, count, nonfinite numeric or mutually inconsistent DTI/debt must not be accepted.

These are finance/reference assertions, **not** ML results. Do not hardcode an eligibility result or measured score in a sample fixture unless computed via the actual policy engine in a later slice.

## 6. Concrete file touch list and ownership

| File/path | Action | Owner |
|---|---|---|
| `backend/app/schemas.py` | Create request/response Pydantic types with comments | Backend |
| `backend/app/finance.py` | Implement deterministic finance helpers | Backend |
| `backend/tests/test_schemas.py` | Valid/invalid/boundary cases | QA + backend |
| `backend/tests/test_finance.py` | Reference formula and invariants | QA + backend |
| `samples/applicant_a.json`, `samples/applicant_missing_fico.json` | Create clearly fictional fixtures | QA |
| `.github/workflows/ci.yml` | Run lint/pytest on PRs | Integration |
| `README.md`, `.env.example`, `.gitignore`, requirements | Setup | Integration |
| `docs/` nine files | Copy approved planning pack verbatim | Integration |

`ml/` and `frontend/` may initially contain README/package skeletons; **no fabricated functionality**. No artifact file committed in S0.

## 7. Acceptance gates / evidence

- [ ] Team agrees S0 owner and Python/dependency versions.
- [ ] Fresh virtual environment can install the baseline dependencies.
- [ ] `python -m pytest backend/tests -q` passes real tests.
- [ ] `ruff check backend` passes if Ruff configured.
- [ ] Fictional complete case validates; invalid/partial cases handled according to spec.
- [ ] Finance reference computations match independent expected results.
- [ ] CI runs on a branch without local Kaggle data or a trained model.
- [ ] No server response advertises risk prediction or public launch.
- [ ] README explains units and how to run tests.
- [ ] Integration owner reviews S0 diff and records command outputs/commit in `status.md`.

## 8. Agent handoff prompt (copy to Codex/OpenCode)

> Read the authoritative root `AGENTS.md`, `status.md`, `slice-spec.md`, `TRD.md`, and `TESTING.md`. The copies under `docs/` are an S0 snapshot. Implement **S0 only**. Before editing, propose exact files, dependencies and tests. Create the project scaffold, validated request/response schemas, finance helpers, fictional JSON fixtures and a CI/test baseline. Do not train or load a model, create fake default probabilities, implement future endpoints or change the feature/cohort contract. Run and report actual tests. Stop after S0 and request human review; do not mark S1 active yourself.

## 9. Closeout template

```markdown
Slice S0 completed? YES / NO
Commit/PR:
Owners:
Files changed:
Dependency versions:
Commands and actual outputs:
Required invariant tests:
Missing/failed checks:
Scope deviations:
Approval:
Next slice decision:
```

**Next intended slice after approved S0:** **S1 raw audit**, defined in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md). Only the team/integration owner changes this file when S0 is signed off.
