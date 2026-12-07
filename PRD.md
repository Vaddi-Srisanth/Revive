# REVIVE — Product Requirements Document (PRD)

**Document ID:** REVIVE-PRD-001  
**Status:** S0–S8 accepted through local commit `68979427f12d96189f8e894b8e326def08057633`. Owner-approved academic cleanup is active on `codex/academic-cleanup`: simple local startup, clearer source organization and preserved isolated research. No commit, push, publication or deployment is authorized. See status.md for actual checks; scientific limitations remain explicit.
**Version:** 1.0 | **Date:** 2026-11-11  
**Product name:** REVIVE — Explainable Loan Eligibility & Repayment Risk Intelligence  
**Ownership:** Four-person hackathon team; designate a product/integration owner before code starts.  
**Companion documents:** [TRD](TRD.md), [ML_RESEARCH](ML_RESEARCH.md), [APP_FLOW](APP_FLOW.md), [IMPLEMENTATION_PLAN](IMPLEMENTATION_PLAN.md), [AGENTS](AGENTS.md), [slice-spec](slice-spec.md), [TESTING](TESTING.md), [status](status.md).

## 1. Mission and non-negotiable problem fit

Build a **publicly accessible, working decision-support application** for a Credit Risk Evaluator reviewing fictional cases to:
1. assess applicant eligibility against an **explicit illustrative product policy**;
2. estimate **historical charge-off risk** using a trained, saved, calibrated ML pipeline evaluated on funded Lending Club loans;
3. explain which application-time features influence model predictions, where supported;
4. investigate the **stability** of outputs under internally consistent hypothetical changes;
5. prioritise additional evidence for missing or ambiguous data;
6. compare **financially feasible loan alternatives** under declared pricing and product assumptions; and
7. export/inspect an auditable decision summary, never a fabricated lender approval.

REVIVE is **not a bank, not a real lending/underwriting service, and not an India-validated credit model**. This is a US-dollar historical-research prototype. The fixed 12% annual reducing-balance interest rate is a **demonstration pricing assumption only**. The model cannot predict that a new offer *causes* lower repayment failure.

### 1.1 Product promise

> A credit assessment should communicate not only a risk estimate, but also **what information supports it, which uncertainties matter, whether the decision is stable, and which alternatives satisfy transparent affordability rules**.

### 1.2 Why it is distinctive

Unlike a prediction-only model dashboard, REVIVE connects a single applicant input contract to three genuinely interactive analysis tools:
- **Decision Stability Lab:** recomputes the actual trained model under consistent financial scenarios and displays the policy outcome, probability change in percentage points, and out-of-distribution cautions.
- **Evidence Priority:** ranks missing, unsupported and clarification findings with a versioned deterministic decision-impact policy. It distinguishes blocked risk/financial outputs, support review and informational preprocessing, explains each action, and uses stable ties. This is transparent rules, not measured value of information or feature importance.
- **Responsible Alternatives:** compares supported smaller 36-month amounts against a declared minimum borrowing need using shared server-side affordability, cost and illustrative policy calculations. S7 does not compute alternative historical-risk probabilities or promise optimality, approval or causal improvement.

## 2. Users, jobs, and constraints

| Persona | Primary job | Success condition |
|---|---|---|
| Credit Risk Evaluator (primary operator) | Review application and communicate limitations | Can distinguish eligibility rule outcomes from trained-model risk |
| Applicant (read-only demonstration) | Understand payment capacity and evidence needed | Sees transparent explanations; no guaranteed approval language |
| SDC-I faculty evaluator | Test system with inputs, inspect provenance and reproduce results | Functional public URL, API docs, local Postman tests, reproducible ML report |
| Student maintainer / ML reviewer | Audit data, drift, and performance claims | Dataset/cohort provenance, frozen model versions, calibration results |

**Platform:** Desktop-first responsive web UI; mobile legible. **Default currency:** USD everywhere. **Primary term:** 36 months. **Data entry:** application-stage financial and credit bureau attributes. **Accessibility:** readable contrast, descriptive labels, keyboard access, text equivalents for chart signals.

## 3. Product requirements and acceptance criteria

Priority scale: **P0** required for core end-to-end deployment; **P1** signature feature; **P2** conditional enhancement. Each row defines real behaviour, not a mocked success path.

| ID | Priority | Behaviour | Acceptance criterion |
|---|---|---|---|
| P-01 | P0 | Enter borrower financial and credit fields using clear units | Field dictionary matches the 11-column model feature contract; 36-month term disclosed |
| P-02 | P0 | Validate invalid requests before inference | Numeric type/range, category constraints, and cross-field rules produce structured 422 errors |
| P-03 | P0 | Return model-estimated historical charge-off probability | Real saved artifact used; probability within [0,1], with model/cohort version and target label |
| P-04 | P0 | Independently evaluate loan policy and affordability | Never derive `APPROVE` solely from classifier threshold; rules versioned and explicit |
| P-05 | P0 | Show disclaimer and uncertainty | Historical funded-loan US model; unsupported geography/product cautions displayed |
| P-06 | P0 | Public deployment, after separate approval | Single HTTPS frontend/API origin; truthful /readyz, /health and metadata; real fictional case tested externally. Debug docs stay disabled publicly and are local opt-in only |
| P-07 | P0 | Evidence and prediction test coverage | Automated tests cover schema, output, pipeline integrity and deployed API |
| P-08 | P1 | Decision Stability Lab | Scenario changes invoke actual model; DTI/debt dependencies recomputed; non-causal labels |
| P-09 | P1 | Evidence Priority | Tested deterministic priority by actual output dependencies, support and policy findings; stable ties, affected outputs and next actions; no fabricated quantitative impact |
| P-10 | P1 | Responsible Alternatives | Bounded supported smaller amounts meeting an explicit positive minimum need; real EMI, cost, debt-burden and policy differences; original preserved and no fake alternative risk |
| P-11 | P1 | Explanations | SHAP if verified and resourced; otherwise a transparent documented non-SHAP explanation and no SHAP claims |
| P-12 | P1 | Decision report | Readable printable report from genuine current original/evidence/sensitivity/alternative outputs; missing or stale sections explicit; accessible browser Print / Save as PDF |
| P-13 | P1 | Cohort and model report | Chronological train/validation/test with calibration and class imbalance evaluation, no cherry-picking |
| P-14 | P2 | Selection-bias observatory | Descriptive accepted/rejected analysis, clearly states rejected outcomes unobserved |
| P-15 | P2 | Financial documents | Fictional document extraction and consistency only; no real-identity collection or authenticity claims |
| P-16 | P2 | Multiple tenures | EMI-only comparisons clearly labelled, until separately validated risk model supports other tenures |

### 3.1 Core decision semantics

**Eligibility (`eligibility_status`)** is a deterministic policy outcome: `PASS`, `REVIEW`, or `FAIL` under an *illustrative* lender rule set. **Risk (`predicted_chargeoff_probability`)** is a fitted model estimate for the historical funded, 36-month resolved-loan task. **Review recommendation (`next_action`)** is a decision-support workflow instruction: `CONTINUE_REVIEW`, `REQUEST_EVIDENCE`, `REASSESS_TERMS`, or `REFER_HUMAN`. None equals a legally binding approval.

No automated final acceptance or rejection of an actual person. No invented credit decision explanation.

## 4. Supported inputs and UI meanings

Primary ML schema, 11 features, exact names defined in `TRD.md` and `ML_RESEARCH.md`:
`loan_amnt`, `annual_inc`, `dti`, `emp_length`, `home_ownership`, `purpose`, `fico_range_low`, `delinq_2yrs`, `revol_util`, `inq_last_6mths`, `open_acc`.

- `dti` is **existing-debt-to-monthly-income in percentage points**, historically excluding the new Lending Club loan and subject to dataset definition/availability. `20` means 20%, not 0.20.
- S5 reuses `POST /api/v1/assess` for one hypothetical scenario at a time. By default, anchor existing monthly debt to the original API response and hold it fixed when income changes; send `dti:null` so the backend derives the new ratio. If the original assessment supplied only DTI, the baseline API has inferred the debt under the demonstration convention.
- An explicit **Set hypothetical DTI** mode replaces the existing-obligation assumption: send scenario income and DTI with `existing_monthly_debt_usd:null`, letting the backend derive replacement debt. Never add this debt to the original obligations. Keep the exact original financial pair for zero-change and loan-only scenarios, including the API's 0.5-percentage-point consistency tolerance. The remaining eight model features and 36-month term stay unchanged.
- `loan_amnt` historically may be the posted/listed amount after lender adjustment, not always the untouched requested amount; disclose the limitation.
- Credit history features may come from a bureau; they are not optional invented defaults. If a complete feature set is missing, support a clearly labelled provisional estimate only if the pipeline handles missing values and the review workflow requires verification; otherwise request evidence and withhold score.
- Separate **historical model DTI** from **new-loan total debt burden**. Combined demo burden = `(existing obligations + illustrative EMI) / monthly income`; never feed it back into the historical DTI feature.

## 5. Illustrative eligibility policy (version `demo-policy-v1`)

Product policy is **not** inferred from Lending Club rejection labels or presented as universal RBI rules. Subject to documented configurable thresholds:
- Supported product: US-dollar 36-month unsecured-style loan; loan amount within the **selected cohort's observed support** and configured demonstration product range (actual numeric bounds established by training EDA; do not guess them).
- Annual income positive, credit values valid, and contradictory critical fields require review.
- Calculate EMI using nominal annual rate 0.12 and monthly reducing-balance amortisation (`r = 0.12/12`), with 36 monthly payments, excluding fees and insurance.
- Compute combined monthly debt burden; **40% is an explicitly illustrative affordability review guideline**, not a regulatory threshold.
- If inputs missing/conflicting or outside observed support: `REVIEW` or withhold risk score, not automatic denial.
- If 40% burden exceeded: `REVIEW` for affordability and propose terms; hard `FAIL` only for configured product-ineligible conditions, not solely a learnt high risk score.
- No age-based rule without an age field and justified user input; no unsupported 'RBI-approved' or 'bank-qualified' text.

## 6. Primary user journey and demo narrative

1. Reviewer opens landing and sees methodology limitations and a **Load fictional demo applicant** button.
2. Completes financial details and credit-history fields; clearly sees required versus verification-needed labels.
3. Clicks **Assess loan**; backend validates, uses real pipeline and policy module, displays risk and eligibility **in separate panels**.
4. Opens **Stability Lab**, changes the hypothetical loan amount, annual income or explicitly selected existing-DTI assumption; the backend recomputes related debt measures. Compare actual baseline/scenario API results with signed USD and percentage-point differences, assumptions and support warnings. The original assessment stays intact; controls remain page-local, with only a bounded current-context volatile handoff of a genuinely computed comparison for S7 reporting.
5. Marks evidence unknown or opens a valid incomplete draft; **Evidence Priority** ranks actual missing/support/policy findings, explains which outputs are blocked or need review, and links to the relevant Assessment control. Missing evidence is not labelled high credit risk.
6. Restores the verified value; assessment recomputes; report records why status changed.
7. Opens **Alternatives** on Explore, declares a positive minimum borrowing need and requests a bounded set of supported smaller amounts. Compare actual server EMI, costs, burden, policy and financing tradeoffs against the original; candidate historical risk is explicitly not computed.
8. Opens **Decision Report** and uses Print / Save as PDF. The report reflects only genuine current available sections and marks missing, unavailable or stale analysis honestly; no false approval letter or audit certification.

## 7. Boundaries and exclusions

**Explicitly out of scope:** chatbot/RAG assistant; psychometric credit profiling; GRU/Transformer as product requirement; causal effect guarantees; stochastic multi-agent borrower twin; climate scoring; Indian CIBIL/INR inference from US-trained FICO/USD data; real bank integration; handling live sensitive documents; automatic final credit decisions; identity verification; application fee collection; interest-rate prediction; retraining in production; unreviewed multi-model voting; loan terms outside validated ML support.

**Allowed as future independent research:** UCI credit-card sequential benchmark, controlled causal simulations, advanced fairness study, proper reject inference, document consistency check, 60-month model. These must **never block** P0 or P1 features.

### Academic cleanup and research boundary — November 14, 2026

Use one local entry point, `python local_execution/run_app.py`, to serve the same six
HTML pages/seven experiences and FastAPI on `http://127.0.0.1:8000`. No runtime
mode file, cloud configuration or model selector is required. Existing API,
finance, privacy and frozen-model behavior remain unchanged; clearer file names
and a code walkthrough support academic explanation.

The separately authorized Logistic Regression/Random Forest/stacking/optional
PCA experiments remain offline research only, using approved development and
validation partitions. No experimental estimator is selectable in the app or
supplies new applicant predictions. The production S2 model, eleven-feature
contract, saved metrics and consumed 2014 holdout remain protected. Actual
exploratory results and their limitations remain in ML_RESEARCH and status.

## 8. Product success / failure measures

**Engineering:** a public user can submit a valid sample and receive a real model-backed response; documented API error behaviours; live frontend/backend integration; deterministically reproducible EMI and policy outputs; no exceptions for common edge cases.

**ML:** held-out 2014 ROC-AUC, average precision, Brier score, calibration plot, confusion matrix at validation-selected operating threshold; performance reported with true population denominator; no fabricated thresholds or metrics. Success is **credible measured performance** rather than an invented target of >95% accuracy.

**Evidence Priority:** the owner-approved S6 scope is a deterministic decision-impact policy, verified with exact synthetic ordering tests and fictional API/UI cases. It must go beyond a missing-fields list by explaining financial dependencies, risk blocking, support concerns, illustrative policy and nonblocking notes. The original masked-data sensitivity-acquisition experiment remains a future research protocol in ML_RESEARCH, **NOT RUN**; no empirical acquisition superiority, feature importance, probability-impact or value-of-information claim is made.

**Stability:** show actual recorded score changes and policy flips for tested scenarios, guard against unsupported values; do not imply causation.

**Alternatives:** EMI, interest, burden and policy reconcile with the existing server helpers. Candidates remain positive, smaller, within observed amount support and above the stated borrowing need; no zero-loan or optimality claim. S7 uses only the same 36-month/12% assumption, clearly a demonstration rather than a lender quote. No candidate risk or refinancing product is invented.

**Report:** original model risk or WITHHELD, policy, finance and current source context remain distinct from optional evidence, sensitivity and finance-only alternatives. Use only actually available sections, preserve timestamps and limitations, and verify browser print preview. A volatile section handoff may recover genuine results for the current original; lost or stale sections must never be polished into invented analysis or durably stored manual profiles.

## 9. UX and presentation guardrails

- Never display “Approved” without “illustrative policy only / human review required.” Prefer `PASS / REVIEW / FAIL` for policy status.
- Always distinguish percentages (`12%`) from probability (`0.12`) and percentage-point changes (`+3 pp`).
- Surface the **observed training cohort**: resolved 36-month US loans issued 2011–2014; chronological test 2014; exact final training versions attached.
- Zero deceptive animations or hardcoded risk jumps. Keep a coherent applicant story and show evidence changes in actual backend output.
- Explain missing employment history ≠ 0 years and absence of FICO ≠ low FICO.
- Include fallback state when server is sleeping or model unavailable.
- Report model limitations as part of professionalism, not apologetic fine print.

## 10. Release gates and change management

A release is not ready until `TESTING.md` gates pass and `status.md` records evidence. If research contradicts a design choice (e.g., unexpected target leakage or unusable feature), document the change in `ML_RESEARCH.md` and update API/UI/test contracts together. No silent model swaps. See `AGENTS.md` for coding-agent scope control.

**Dependencies:** `ML_RESEARCH.md` is canonical for cohort, features and evaluation. `TRD.md` is canonical for API and engineering contracts. `APP_FLOW.md` is canonical for screen behaviours. `status.md` is canonical for current progress, not for historical facts.

## Faculty submission roadmap

Deadline: November 21, 2026. The submission requires a verifiable Kaggle Models URL and version. The live prediction API URL is separate. See docs/s3.5-academic.md.

The faculty handoff requires the academic brief, verified Kaggle Models URL and version, and a working multi-page browser demonstration. See docs/s3.5-academic.md.


## Owner-approved local Review Records demonstration

The separate Review Records page supports CRUD for fictional scenario labels, notes and workflow statuses. It runs on loopback as an educational MySQL demonstration. Existing assessment and report flows remain volatile. See TRD §13 and the active slice.
