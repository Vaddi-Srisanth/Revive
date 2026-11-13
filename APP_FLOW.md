# REVIVE — Application Flow, UX States and Demo Narrative

**Document ID:** REVIVE-UX-001 | **Version:** 1.0 | **Date:** 2026-11-11  
**Primary personas:** lending reviewer (fictional demonstration), applicant viewer, hackathon judge.  
**References:** [PRD.md](PRD.md) for product requirements, [TRD.md](TRD.md) for response field names, [TESTING.md](TESTING.md) for UX gates. Every screen below must honestly reflect model availability.

## 1. Experience principle

The app is one clear decision workflow, **not** a collection of disconnected AI feature cards. User understands **(a)** what inputs the system knows, **(b)** whether enough evidence exists to assess a historically funded US loan, **(c)** what model estimated, **(d)** what demo affordability policy says, and **(e)** what additional data or different loan terms change. Terms: **risk estimate**, **illustrative eligibility**, **evidence priority**, **what-if scenario**, **loan alternative**. Forbidden: guaranteed approval, real-world causal improvement, RBI-approved threshold, real Indian credit score, certain future outcome.

## 2. Visual information architecture

**Desktop:** top product bar + model/cohort chip (neutral text, not attention-grabbing status badge), five-step navigation: `Application → Assessment → Stability → Evidence → Alternatives → Decision Report`. **Mobile:** stacked sections with accessible progress and sticky assessment actions where useful. No login, chat widget, applicant identifiers or upload of real documents. The user can navigate backward without losing typed state, and restoring demo case clears stale results.

```
Landing/methodology
  └── Application form + Load fictional case
       ├── Validate locally and on API
       └── POST /api/v1/assess
            ├── Assessment: policy, historical charge-off risk, EMI, limitations
            ├── Stability Lab: POST /api/v1/stability
            ├── Evidence Priority: POST /api/v1/evidence/priority
            ├── Alternatives: POST /api/v1/alternatives
            └── Decision report (client-side, current assessment only)
```

The three advanced sections are **progressively disclosed** after a baseline assessment. The UI **must not** imply a model has been trained or loaded before the backend confirms it.

## 3. Page-by-page functional specifications

### S0 — Landing and methodology

**Purpose:** establish trust and purpose quickly. **Visible content:** REVIVE name, one-sentence problem statement, “US historical Lending Club 2011–2014, 36-month funded loans; model distinguishes Fully Paid / Charged Off,” and clear disclaimer that outputs support fictional review only. Distinguish the app from a bank approval portal. Place two calls to action: `Start assessment` and `Load fictional demo applicant`. Provide `How this works` expandable explanation with **eligibility ≠ risk** and dataset limitations; show `Model unavailable` if `/health` reports failure.

**On mount:** call `/health` (short timeout) and `/api/v1/metadata`; validate `supported_term_months=[36]`, `currency="USD"`, and expected schema. If either fails, show meaningful error and retry; do not assume hardcoded feature vocabularies are fully authoritative.

### S1 — Applicant financial details

**Section A — Requested financing:** loan amount in **USD**, term fixed at **36 months**, purpose (`purpose`) from supported options; optional minimum funding requirement for alternatives. Display a note: historical `loan_amnt` may reflect lender-adjusted listed amount.

**Section B — Income and obligations:** annual income in **USD/year**, qualifying existing monthly debt payments in **USD/month** (preferred for intuitive entry), and read-only derived model DTI in **percentage points**. Offer advanced “Enter DTI directly” toggle when payments aren't known; preserve which field was the source of truth. When both entered, show any mismatch and prevent score submission with 422-compatible message. Combined new-loan burden is shown **only after** EMI calculation, never as model DTI.

**Section C — Employment/housing:** `emp_length` categorical selector with an explicit `Unknown / not verified` state; `home_ownership` source vocabulary.

**Section D — Credit-bureau details:** `fico_range_low`, `delinq_2yrs`, `revol_util`, `inq_last_6mths`, `open_acc`; explain these are genuine bureau attributes and **not to be guessed**. Default blank means unknown, not 0. Expanded panel may show definitions and why missing FICO prevents a model-backed score.

**Validation:** required for a model score = `loan_amnt`, `annual_inc`, `dti` or debt from which it can be derived, `home_ownership`, `purpose`, FICO and the three bureau counts. Missing `emp_length` and `revol_util` are allowed by the scientific preprocessing contract with explicit caveat. Range bounds come from metadata. Invalid numeric input is not silently corrected. Use normal text labels plus units; do not use sliders with coarse precision for every high-impact numerical value (user can type exact amounts).

**Primary CTA:** `Assess this loan`. **Secondary:** `Mark a field unknown` for controlled demo; this must genuinely set it null. During submit, disable button, show status, retain draft, call only API; prevent duplicate requests from rapid clicks.

### S2 — Assessment result

**Layout:** two independent high-priority panels and a third affordability panel.

1. **Illustrative eligibility:** `PASS | REVIEW | FAIL` from `eligibility.status`, list each rule and reason. `PASS` must have caption “passes demonstration product checks; not actual lender approval.”
2. **Model historical risk:** `risk.status=AVAILABLE` displays actual `predicted_chargeoff_probability` as percentage with honest precision (e.g., 1 decimal), target description, model version and cohort. No made-up risk band. `WITHHELD` displays “Insufficient evidence for model-backed score” plus missing inputs. Never display a placeholder 0%.
3. **Affordability:** 12% assumed annual reducing-balance rate, EMI USD/month, total monthly obligations, combined burden percentage and the illustrative 40% review guideline. Explain excluded fees and source of existing obligations.

**Explanations:** policy reasons are deterministic; model-level reasons can use validated explainability only if implemented. “DTI failed policy” must not be presented as a SHAP causal explanation. Show `support.warnings` and non-supported values when returned.

**Next-action banner:** use API enum `CONTINUE_REVIEW | REQUEST_EVIDENCE | REASSESS_TERMS | REFER_HUMAN`; describe action, not final loan approval. Button navigation to the relevant section.

**Error states:** when API offline, retain previous assessment only if explicitly labelled **stale** with original input hash/time; better default clear dependent results as soon as source inputs change. A failure never produces a green “approved” UI.

### S3 — Decision Stability Lab

**Visible:** baseline income, loan amount, DTI and combined burden; signed income change control `−40%..+40%`; loan amount change within server bounds; scenario results for a user-selected case and optionally standard −5/−10/−20% stress cases. Display baseline vs scenario probability from actual API if available, numerical delta in **percentage points**, model support warnings, baseline vs scenario EMI/burden and whether illustrative policy status flipped.

**Invariants:** when income changes, existing monthly debt stays fixed, so `annual_inc` and `dti` update together; unchanged bureau features remain unchanged. New-loan payment is not included in model DTI. If no baseline risk, scenario risk is `Unavailable`; finance calculations may remain available when inputs suffice. No fabricated default-risk jump or claim that changing a loan amount causes a reduction in real-world defaults. Scenario traces should show effective inputs for easy verification.

**Actions:** `Recalculate scenario`, `Reset to baseline`, `Compare scenarios`. Changing sliders invalidates displayed scenario results until a fresh API response arrives. Use `POST /api/v1/stability` not independent frontend probability arithmetic.

### S4 — Evidence Priority

**Purpose:** distinguish missing information from contradictory/invalid information and show a meaningful *rank* of potentially helpful next checks. Users can set one or more specific model-supported fields to “not known.” The panel shows missing fields, whether current assessment is WITHHELD, method `sensitivity-ranked-v1` or clearly labelled fallback `required-field-order`, ranked fields, rationale and uncertainty caveats.

**Workflow:** user marks `fico_range_low` unknown; system withholds risk; evidence service suggests verification order. Reviewer enters verified fictional FICO and reassesses; results refresh and show change. A genuinely computed sensitivity score is only displayed if backend has a trained reference distribution and benchmarked method. Simple required-field warning MUST NOT masquerade as research-grade value-of-information. If evidence method `UNAVAILABLE`, show explicit reason and required-field checklist.

**Privacy:** no document upload or real bureau connection in v1. “Verify” means manually provide a value in a fictional demonstration. Do not claim documents are authenticated or verified automatically.

### S5 — Responsible Alternatives

**Inputs:** latest assessed application, `minimum_financing_need_usd` (≤ requested amount; >0), maximum candidates. Server generates 36-month amount candidates that satisfy product support; no amount above original, no zero-loan candidate. Display table sorted by declared affordability criteria with **loan amount**, **36 months**, **illustrative 12% APR**, **monthly EMI**, **total interest**, **combined burden**, **model what-if risk** if available and **trade-off**.

**Rule:** “feasible” means passes the demonstrator's **product, minimum-need and affordability constraints**, not that a bank would approve or offer that rate. If no candidate satisfies constraints, show “No feasible illustrated alternative under these assumptions,” not “AI failed.” If P2 24-/60-month figures exist, label **EMI only; no trained risk estimate for this term** and display in a separate section. Never silently turn term to 60 in a 36-month-only model.

**Comparison:** baseline requested loan is always shown separately even if infeasible. Rank on explainable objectives, e.g., feasible first; lowest monthly burden; then total interest; do not conflate lowest risk estimate and best borrower outcome.

### S6 — Decision report and export

**Single-source report:** generated from latest verified API responses and input snapshot, not a second hidden model. Sections: anonymous case reference, UTC timestamp, dataset/maturity notes, 11 feature values with evidence statuses, model version, target/cohort, eligibility checks and policy version, risk or withheld reason, sample/scenario deltas, evidence priority method, alternative options and numeric assumptions, human-review notice.

Export as **plain text or Markdown** (client-side `download_button`); PDF export only if independently requested/implemented and visually verified. Do not include actual name/identifier. Report title: “REVIVE demonstration assessment — not a credit approval letter.”

## 4. Detailed state transitions

| State | Entered when | UI behaviour | Allowed next action |
|---|---|---|---|
| `EMPTY` | No applicant entered | Prompt to start or load fictional demo | Edit, load |
| `DRAFT` | Any field changed | Invalidate dependent earlier results; show unsaved inputs | Validate |
| `INVALID` | Locally/server-invalid typed values | Inline fields + error summary; no model call accepted | Correct |
| `SUBMITTING` | Assess POST in flight | Disable submit; show spinner and cancel-resistant UX | Wait / retry |
| `ASSESSED` | Valid response with `risk.AVAILABLE` | Show actual risk and eligibility separately | Explore tools |
| `NEEDS_EVIDENCE` | `risk.WITHHELD`, incomplete draft | Show why and evidence request CTA | Evidence |
| `REVIEW` | Policy/manual-review conditions | Show rules and limitations | Stability / alternatives / human |
| `SCENARIO_LOADING` | Scenario API call | Baseline stays visible; scenario results pending | Wait |
| `SCENARIO_READY` | Scenario response | Show real numeric differences and warnings | Reset / compare |
| `SERVER_UNAVAILABLE` | Network/503 | Clear unsupported outputs, inform user, retry | Retry |
| `STALE_RESULTS` | Inputs changed after an assessment | Explicit stale marker or clear all dependent results | Reassess |

Only API response can set model `AVAILABLE`. Local derived visuals may render EMI previews, **never a model probability**. Preserve user form state when navigating, clear incompatible state when `model_version` changes.

## 5. Sample demonstration story (fictional data, no predetermined score)

**Case “Applicant A” (fabricated for presentation):** 36-month, **$15,000** request, **$60,000/year** income, **$1,000/month** qualifying existing debt, employment **5 years**, `RENT`, `debt_consolidation`, lower FICO bound **680**, prior delinquencies **0**, revolving utilisation **35%**, recent enquiries **1**, open accounts **6**.

**Walkthrough (approximately 3–5 minutes, timing not guaranteed):**

1. Load Applicant A, explain historical US dataset and 36-month scope.
2. Assess; show the **actual model result** and separately the demo policy outcome; do not rehearse a specific probability before training.
3. Apply −10% income shock. Backend holds $1,000 existing obligations fixed, derives new income and DTI, returns actual scenario risk and policy effect.
4. Mark FICO unknown, show withheld score and evidence priority; enter **680** again and refresh assessment (the case is fictional; no document was really verified).
5. Compare 36-month amount candidates subject to minimum financing need (e.g., $9,000); explain EMI and total interest with 12% illustrative rate.
6. Export report and explain selective-label limitation: funded-only outcomes; 27M+ rejected records have no observed subsequent repayment status.

**Zero-fabrication rule:** never write demo narration asserting that a scenario “moves risk from 5% to 45%” unless that is literally the saved model output for the stated input and model version. Any prerecorded screenshots must identify their model/version and date.

## 6. Visual components and accessibility

- Hierarchy: clear section titles, prominent numeric units, risk-vs-policy split, accessible single-colour neutral UI with limited semantic colours for warnings.
- Inputs: exact typed USD for income/amount, contextual help and source metadata, no unexplained engineering feature names as primary labels. Show field key in tooltips for transparency.
- Graphs: line chart (income shock vs observed model predicted probability), horizontal comparison (baseline vs scenario affordability), alternatives table; never imply line values observed continuously if the model was queried only at discrete points.
- All charts get text equivalents; warnings do not rely on colour alone. Keyboard navigation and touch-friendly controls.
- Informational statuses distinct from actual lending acceptance; avoid unnecessary green success badges for `PASS`.
- Every displayed percentage clearly shows whether it means risk probability, combined burden or percentage-point delta.

## 7. Testable UX acceptance examples

| ID | Given | When | Then |
|---|---|---|---|
| UX-01 | Server model healthy | Reviewer opens landing | Reads USD/US/36-month caveat and can load synthetic example |
| UX-02 | Missing FICO | User requests assessment | Risk unavailable, reason shown, evidence step offered; never 0% |
| UX-03 | Employment unknown | Other features valid | Outcome clearly marked as using `Unknown` handling; no invented employment duration |
| UX-04 | Baseline assessed | User applies −10% income scenario | New DTI uses fixed existing debt; server returns actual p change or WITHHELD |
| UX-05 | Policy burden above threshold | User explores alternatives | Feasible 36-month candidates, if any, show explicit total cost and financing trade-off |
| UX-06 | Candidate tenor 60 months | No 60-month risk model | EMI-only label; risk null; no 36-month model reused |
| UX-07 | API unavailable | User clicks assess | Clear retry, no fake result or silent previous score |
| UX-08 | User changes input | Old response displayed | Old results cleared or unmistakably marked stale |
| UX-09 | User exports report | Current results available | Report mirrors latest server values and includes caveats |

## 8. UX scope gate

P0 screens: landing, form, assessment and health/errors. P1 after model passes science gates: Stability, Evidence, Alternatives, report. Do not design or implement an Indian-loan-mode tab, real document upload, personalised loan offer, chatbot, authentication or multi-agent dashboard under this spec. See [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) for active slice sequencing.

## Faculty submission roadmap

Deadline: November 21, 2026. The submission requires a verifiable Kaggle Models URL and version. The live prediction API URL is separate. See docs/s3.5-academic.md.

The six-page browser navigation and visual rules are specified in docs/s4-design.md. The screen labels above describe the UX. Implementation slice assignments follow the page matrix in the design contract.
