# REVIVE — Application Flow, UX States and Demo Narrative

**Document ID:** REVIVE-UX-001 | **Version:** 1.0 | **Date:** 2026-11-11  
**Primary personas:** lending reviewer (fictional demonstration), applicant viewer, hackathon judge.  
**References:** [PRD.md](PRD.md) for product requirements, [TRD.md](TRD.md) for response field names, [TESTING.md](TESTING.md) for UX gates. Every screen below must honestly reflect model availability.

## 1. Experience principle

The app is one clear decision workflow, **not** a collection of disconnected AI feature cards. User understands **(a)** what inputs the system knows, **(b)** whether enough evidence exists to assess a historically funded US loan, **(c)** what model estimated, **(d)** what demo affordability policy says, and **(e)** what additional data or different loan terms change. Terms: **risk estimate**, **illustrative eligibility**, **evidence priority**, **what-if scenario**, **loan alternative**. Forbidden: guaranteed approval, real-world causal improvement, RBI-approved threshold, real Indian credit score, certain future outcome.

## 2. Visual information architecture

**Desktop:** shared product bar/sidebar and model/cohort status. S4–S5 pages are `Overview → Loan Assessment → Assessment Results → Decision Stability`; active S6 adds `Evidence Priority` at `explore.html` as the fifth functional page. Alternatives and Decision Report remain future S7 plans with no working controls or links. **Mobile:** stacked sections with accessible progress and sticky assessment actions where useful. No login, chat widget, applicant identifiers or upload of real documents. Preserve the documented volatile handoff and its honest empty state when browser recovery is unavailable; restoring a demo clears stale results.

```
Landing/methodology
  └── Application form + Load fictional case
       ├── Validate locally and on API
       └── POST /api/v1/assess
            ├── Assessment: policy, historical charge-off risk, EMI, limitations
            ├── Stability Lab: one hypothetical POST /api/v1/assess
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

### S3 — Decision Stability Lab (implementation slice S5)

**Visible:** a timestamped original assessment and a clearly separate hypothetical
scenario. Native number controls accept loan amount and annual income; an
explicit obligations-mode selector enables existing DTI editing. Show real
baseline/scenario historical risk, monthly EMI, existing monthly debt, combined
burden and illustrative eligibility. Risk and burden differences use percentage
points; monetary differences use signed USD amounts with their time units.

**Default accounting:** hold the baseline API's qualifying existing monthly debt
fixed. An income change sends that debt and `dti:null`; FastAPI derives model
DTI. **Explicit DTI mode:** entered DTI and scenario income replace the assumed
existing obligations, with debt sent as null for backend derivation. Explain
that this changes debt rather than adding it to the baseline. Zero-change and
loan-only scenarios preserve the original accepted DTI/debt pair exactly.

**Invariants:** retain the other eight model features, unknown evidence and the
36-month term. Proposed EMI never becomes model DTI. Disclose effective input
values/source, changes and constants. Any displayed accounting DTI derived from
returned backend debt/income is identified as display-only. EMI, burden, policy
and model risk come only from actual `/assess` responses. Missing quantities
stay unavailable; a risk difference requires both valid probabilities from the
same model. Finance may remain comparable when unchanged bureau evidence
withholds risk. Surface missing evidence and observed-support warnings for both
assessments; never force a monotonic risk direction or imply causal improvement.

**Actions:** `Compare scenario` and `Reset to baseline`. One scenario is submitted
per action using Fetch to the unchanged `POST /api/v1/assess`; the earlier
planned batch `/stability` route is not implemented. Edits/reset/new requests
abort or invalidate older work, and a late response cannot restore stale output.
The baseline stays visible while loading; errors provide retry guidance without
inventing a scenario result. Reset clears the hypothetical result and restores
baseline controls without replacing the original assessment.

**Privacy/lifecycle:** scenario state remains page-local and is never saved as an
assessment or persisted. Refresh resets to baseline. Recheck baseline identity,
expiry and model compatibility before accepting a comparison. Direct navigation
without a recoverable baseline shows an honest empty state. If manual cross-page
handoff is unavailable, explain the privacy limitation and link to Assessment;
the exact labeled fictional case can use only its existing bounded S4 fallback.
No manually entered scenario may broaden that fallback.

**Visuals:** start comparison bars at zero, use a fixed 0–100% risk scale and a
common zero-based burden scale that does not hide values above 100%. Include
exact textual values and deltas; no implied continuous response curve, causal
claim, significance test or confidence interval from a single comparison.

### S4 — Evidence Priority (implementation slice S6)

**Purpose:** distinguish missing input, unsupported evidence, incomplete finance,
illustrative policy review and informational preprocessing notes. The actual
backend method is `decision-impact-policy-v1`, a transparent deterministic rule
policy. It is not ML feature importance, measured probability impact, causal
analysis, a confidence score or formal value of information.

**Starting point:** open the current original assessment or a valid typed
incomplete draft from the existing workspace. A draft is explicitly unscored;
the evidence route does not run inference. Its `READY` evidence status means
requirements are met, never that a historical probability has been calculated.
The page does not overwrite the original or reuse a hypothetical S5 scenario.

**Visible:** completeness presence count out of nine required normalized inputs,
separate risk-evidence and affordability availability, and ranked actionable
cards. Presence does not establish accuracy, authenticity, support or approval.
Each card names the finding and field, priority, reason, affected outputs/effects,
source and next correction action. Blocking findings come first, with financial
availability dependencies before risk-only blockers, then review findings and
informational caveats; equal priorities use the documented stable feature order.
The method and limitations are discoverable alongside the cards.

**Workflow:** mark fictional FICO unknown on Assessment, submit or review the
valid draft, then open Evidence Priority. The service identifies risk withholding
without treating the missing score as high credit risk. If amount/income/debt
evidence is absent, show which finance outputs cannot be computed and which
policy checks need review. Unsupported categories withhold model evidence;
numeric support limits prompt review without clipping. Missing employment or
utilisation remain optional preprocessing caveats. Correction links target
existing Assessment controls; enter only known fictional values and reassess.
Supplying evidence never guarantees approval or a lower risk estimate.

**States:** `SUFFICIENT` means no evidence finding, not guaranteed approval;
`NEEDS_EVIDENCE`, `NEEDS_REVIEW` and `INFORMATIONAL` retain their distinct reasons.
Show genuine complete-evidence and WITHHELD states. Invalid typed or inconsistent
values remain validation errors requiring correction; do not generate successful
rankings by silently replacing them with null or a guessed value. Network/timeout,
malformed responses, version mismatch or an unavailable backend show recovery
guidance, not a fabricated list. No recoverable input means an honest empty state.

**Privacy/lifecycle:** no document upload or bureau connection. “Verify” means
manually supply a fictional value, not authenticate a document. Rankings stay in
page memory; manual profiles never enter durable browser storage. Refresh
recomputes recoverable current inputs; worker loss/expiry/reset returns to the
documented empty state. Reset/newer requests, changed or expired source inputs,
model/policy changes and page exit cancel or invalidate stale work. Preserve the
exact-fictional session fallback only, safe text rendering, visible focus and
accessible result/error announcements. S7 controls remain absent.

### S5 — Responsible Alternatives (future implementation slice S7)

**Inputs:** latest assessed application, `minimum_financing_need_usd` (≤ requested amount; >0), maximum candidates. Server generates 36-month amount candidates that satisfy product support; no amount above original, no zero-loan candidate. Display table sorted by declared affordability criteria with **loan amount**, **36 months**, **illustrative 12% APR**, **monthly EMI**, **total interest**, **combined burden**, **model what-if risk** if available and **trade-off**.

**Rule:** “feasible” means passes the demonstrator's **product, minimum-need and affordability constraints**, not that a bank would approve or offer that rate. If no candidate satisfies constraints, show “No feasible illustrated alternative under these assumptions,” not “AI failed.” If P2 24-/60-month figures exist, label **EMI only; no trained risk estimate for this term** and display in a separate section. Never silently turn term to 60 in a 36-month-only model.

**Comparison:** baseline requested loan is always shown separately even if infeasible. Rank on explainable objectives, e.g., feasible first; lowest monthly burden; then total interest; do not conflate lowest risk estimate and best borrower outcome.

### S6 — Decision report and export (future implementation slice S7)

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
| `EVIDENCE_LOADING` | Current typed inputs sent to evidence route | Show pending review; no invented rank | Wait / retry |
| `EVIDENCE_READY` | Valid current evidence-policy response | Show actual findings, sources and affected outputs; READY is not a prediction | Correct evidence / reassess |
| `SERVER_UNAVAILABLE` | Network/503 | Clear unsupported outputs, inform user, retry | Retry |
| `STALE_RESULTS` | Inputs changed after an assessment | Explicit stale marker or clear all dependent results | Reassess |

Only an assessment API response can set model `AVAILABLE`. S4–S5 visuals use returned EMI, debt burden and risk; S6 shows server-derived evidence readiness, findings and dependencies without a prediction. Local arithmetic is limited to deterministic request construction, input-accounting displays and presentation differences, **never a model probability or a second EMI engine**. Preserve the documented volatile state behavior, and clear incompatible state when `model_version` changes.

## 5. Sample demonstration story (fictional data, no predetermined score)

**Case “Applicant A” (fabricated for presentation):** 36-month, **$15,000** request, **$60,000/year** income, **$1,000/month** qualifying existing debt, employment **5 years**, `RENT`, `debt_consolidation`, lower FICO bound **680**, prior delinquencies **0**, revolving utilisation **35%**, recent enquiries **1**, open accounts **6**.

**Walkthrough (approximately 3–5 minutes, timing not guaranteed):**

1. Load Applicant A, explain historical US dataset and 36-month scope.
2. Assess; show the **actual model result** and separately the demo policy outcome; do not rehearse a specific probability before training.
3. In fixed-payment mode set annual income to $54,000 (−10%). The backend holds $1,000 existing obligations fixed, derives DTI and returns actual scenario risk and policy outcomes. An explicitly edited DTI instead changes the assumed obligations; explain that different assumption before comparing.
4. Mark FICO unknown, show withheld score and evidence priority; enter **680** again and refresh assessment (the case is fictional; no document was really verified).
5. Future S7 only: compare 36-month amount candidates subject to minimum financing need (e.g., $9,000); explain EMI and total interest with 12% illustrative rate.
6. Future S7 only: export a report and explain the selective-label limitation: funded-only outcomes; 27M+ rejected records have no observed subsequent repayment status.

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
