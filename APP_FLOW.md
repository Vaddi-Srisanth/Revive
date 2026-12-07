# REVIVE — Application Flow, UX States and Demo Narrative

**Document ID:** REVIVE-UX-001 | **Version:** 1.0 | **Date:** 2026-11-11  
**Primary personas:** HOD/SDC faculty evaluator, lending reviewer (fictional demonstration), applicant viewer.
**References:** [PRD.md](PRD.md) for product requirements, [TRD.md](TRD.md) for response field names, [TESTING.md](TESTING.md) for UX gates. Every screen below must honestly reflect model availability.

## 1. Experience principle

The app is one clear decision workflow, **not** a collection of disconnected AI feature cards. User understands **(a)** what inputs the system knows, **(b)** whether enough evidence exists to assess a historically funded US loan, **(c)** what model estimated, **(d)** what demo affordability policy says, and **(e)** what additional data or different loan terms change. Terms: **risk estimate**, **illustrative eligibility**, **evidence priority**, **what-if scenario**, **loan alternative**. Forbidden: guaranteed approval, real-world causal improvement, RBI-approved threshold, real Indian credit score, certain future outcome.

### Academic local startup

Run `python local_execution/run_app.py` and open `http://127.0.0.1:8000`. One local
FastAPI application serves the six HTML files/seven experiences and the existing
API; there is no mode-selector screen, text switch, separate frontend server or
cloud prerequisite. Preserve the approved visual identity and all genuine
assessment/evidence/sensitivity/finance/report semantics. Research comparisons
remain offline and never become applicant results or live model options.
A separately published Kaggle URL supplies provenance only, not inference.

## 2. Visual information architecture

**Desktop:** shared product bar/sidebar and model/cohort status. Accepted S4–S7 pages are `Overview → Loan Assessment → Assessment Results → Decision Stability → Evidence & Alternatives → Decision Report`. S8 preserves these six pages while preparing the same-origin production server and HOD demonstration; it does not redesign the journey. **Mobile:** stacked sections with accessible controls and readable financial tables. No login, chat widget, applicant identifiers or upload of real documents. Preserve the documented volatile handoff and its honest empty or missing-section state when recovery is unavailable; restoring a demo clears stale results.

```
Landing/methodology
  └── Application form + Load fictional case
       ├── Validate locally and on API
       └── POST /api/v1/assess
            ├── Assessment: policy, historical charge-off risk, EMI, limitations
            ├── Stability Lab: one hypothetical POST /api/v1/assess
            ├── Evidence Priority: POST /api/v1/evidence/priority
            ├── Finance-only alternatives: POST /api/v1/alternatives
            └── Printable decision report (current genuine available sections only)
```

The three advanced sections are **progressively disclosed** after a baseline assessment. The UI **must not** imply a model has been trained or loaded before the backend confirms it.

## 3. Page-by-page functional specifications

### S0 — Landing and methodology

**Purpose:** orient the Credit Risk Evaluator. Follow the fictional assessment through evidence checks, risk, affordability, Stability and Alternatives, then manually record observations in local Review Records. Use `REVIVE-DEMO-A` for Applicant A. Generate the Decision Report from the original temporary workspace. MySQL retrieval restores only the saved review row. **Visible content:** REVIVE name, one-sentence problem statement, “US historical Lending Club 2011–2014, 36-month funded loans; model distinguishes Fully Paid / Charged Off,” and clear disclaimer that outputs support fictional review only. Distinguish the app from a bank approval portal. Place two calls to action: `Start assessment` and `Load fictional demo applicant`. Provide `How this works` expandable explanation with **eligibility ≠ risk** and dataset limitations; show `Model unavailable` if `/health` reports failure.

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
baseline controls without replacing the original assessment or leaving an old
comparison available to S7 reporting.

**Privacy/lifecycle:** controls remain page-local and refresh resets to baseline.
S7 may hand off only a genuine current comparison through the bounded volatile
worker section store for reporting; it never saves it as the original assessment
or durable browser data. Recheck baseline identity,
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
accessible result/error announcements. S7 adds the separately labelled finance
comparison on Explore while preserving the evidence experience. Its genuine
current findings may use the bounded volatile report-section handoff; no durable
rank/profile storage or empirical importance claim is introduced.

### S5 — Responsible Alternatives (implementation slice S7)

**Inputs and context:** preserve the current original application and require an
explicit positive minimum borrowing need no greater than its requested amount.
Use the existing Explore workspace and current metadata; do not create a second
worker connection that forks the source. The original and S6 evidence stay intact.

**Candidates:** the server generates a bounded deterministic set: 90% and 80% of
the original amount rounded down to cents, plus the smallest cent amount meeting
both stated need and the observed amount minimum. Remove duplicates, unsupported,
nonpositive, below-need and not-strictly-smaller amounts; sort descending and cap
at three. Do not present an arbitrary random grid or financially optimal choice.

**Visible comparison:** original versus smaller amount, unchanged 36 months and
12% nominal reducing-balance APR, actual server EMI, existing debt, combined
burden, total interest/repayment, illustrative policy/checks, signed differences
with USD/month/percentage-point units and reduced-financing tradeoffs. The APR
is an assumption, not a lender quotation. Alternative historical risk is
explicitly not computed; it is not a fabricated lower risk or a false WITHHELD
result. Original historical risk or genuine S5 sensitivity is labelled separately.

**States and guardrails:** an incomplete financial profile may have a genuine
EMI-only comparison with null burden and illustrative REVIEW; unknown income/
debts never become zero. No valid supported smaller amount meeting need gives
an honest reason, not a zero-loan solution or a made-up offer. Invalid need or
inputs remain correction errors. Unsupported amounts and retained non-amount
support cautions stay explicit. A smaller payment never promises approval,
improved real-world creditworthiness or a causal effect.

**Lifecycle:** editing need, source replacement/expiry/reset, newer work,
context change and navigation cancel or invalidate stale comparisons and report
handoff. Loading, timeout/offline/malformed/version errors provide focus and retry
with no fallback numbers. Keep other applicant inputs unchanged and store only
a bounded genuine comparison in volatile memory for the report.

### S6 — Decision Report and Print / Save as PDF (implementation slice S7)

**Single-source report:** `report.html` assembles genuine current original
submitted details, assessment timestamp/model identification, historical risk or
WITHHELD, illustrative policy explanations, EMI/burden, S6 completeness/findings,
available genuine S5 sensitivity and available genuine finance-only alternatives.
Each optional section retains its source date/context. State financial assumptions,
historical US funded/resolved 36-month scope, uncertainty, noncausal caveats and
demo-only human-review limits. No invented audit certification or approval letter.

**Honest availability:** without a recoverable original assessment, show an
empty/recovery state instead of presenting a draft as a model report. Missing,
unavailable, lost, expired or stale optional sections are labelled explicitly;
do not regenerate a polished fictional analysis or treat old values as current.
The bounded volatile section handoff is keyed to the current source and model/
policy context. Ordinary page variables do not survive navigation, and worker
loss is not a successful restore. New report sections never enter durable manual
storage or the exact-fictional original-workflow session fallback.

**Printing:** provide an accessible Print / Save as PDF button using the browser's
print action, not an external service or new PDF library. A print stylesheet
removes navigation/control clutter while preserving readable financial/evidence
tables, section availability messages and limitations with suitable page breaks.
Verify print preview and the actual print action. No report is automatically
transmitted, saved to a backend database or treated as external certification.
Report title: “REVIVE demonstration assessment — not a credit approval letter.”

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
| `ALTERNATIVES_LOADING` | Explicit minimum need and current source submitted | Preserve original/evidence; no invented rows | Wait / retry |
| `ALTERNATIVES_READY` | Valid current finance-only response | Show actual supported comparisons, partial/no-valid reason and tradeoffs | Adjust need / print report |
| `REPORT_PARTIAL` | Original present but an optional section absent/stale | Label missing sections honestly; retain actual original outputs | Run analysis / print partial report |
| `REPORT_READY` | Current original and available sections verified | Show source context, limitations and genuine results | Print / Save as PDF |
| `SERVER_UNAVAILABLE` | Network/503 | Clear unsupported outputs, inform user, retry | Retry |
| `STALE_RESULTS` | Inputs changed after an assessment | Explicit stale marker or clear all dependent results | Reassess |

Only an assessment API response can set model `AVAILABLE`. S4–S5 visuals use returned EMI, debt burden and risk; S6 shows server-derived evidence readiness without a prediction. S7 alternatives are finance-only, and the report assembles genuine available sections without new inference. Local arithmetic is limited to deterministic request construction, input-accounting displays and presentation differences, **never a model probability or a second EMI engine**. Preserve volatile state behavior and clear incompatible sections when the source or model/policy context changes.

## 5. Sample demonstration story (fictional data, no predetermined score)

For the current HOD rehearsal, exact inputs, dated actual reference outputs,
stored model-selection/final metrics and submission gates, use
[docs/hod-demonstration.md](docs/hod-demonstration.md). New S8 observations are
recorded separately in status.md. Public HTTPS and Kaggle URLs remain distinct
unfulfilled deliverables until separately approved and externally verified.

**Case “Applicant A” (fabricated for presentation):** 36-month, **$15,000** request, **$60,000/year** income, **$1,000/month** qualifying existing debt, employment **5 years**, `RENT`, `debt_consolidation`, lower FICO bound **680**, prior delinquencies **0**, revolving utilisation **35%**, recent enquiries **1**, open accounts **6**.

**Walkthrough (approximately 3–5 minutes, timing not guaranteed):**

1. Load Applicant A, explain historical US dataset and 36-month scope.
2. Assess; show the **actual model result** and separately the demo policy outcome; do not rehearse a specific probability before training.
3. In fixed-payment mode set annual income to $54,000 (−10%). The backend holds $1,000 existing obligations fixed, derives DTI and returns actual scenario risk and policy outcomes. An explicitly edited DTI instead changes the assumed obligations; explain that different assumption before comparing.
4. Mark FICO unknown, show withheld score and evidence priority; enter **680** again and refresh assessment (the case is fictional; no document was really verified).
5. Declare a minimum borrowing need (e.g., $9,000) and compare real server-derived smaller-amount EMI, cost, burden and policy under the 36-month/12% assumption. Explain that candidate risk is not computed and less financing is a tradeoff.
6. Open the report, identify genuinely available and missing sections, use Print / Save as PDF and explain the selective-label limitation: funded-only outcomes; 27M+ rejected records have no observed subsequent repayment status.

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
