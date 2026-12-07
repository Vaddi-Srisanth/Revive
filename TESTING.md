# REVIVE — Engineering, Scientific and Release Testing Protocol

**Document ID:** REVIVE-QA-001 | **Version:** 1.0 | **Date:** 2026-11-11  
**Status:** test design, **not test results**.  
**Current slice:** owner-approved academic cleanup and preserved isolated research; actual commands, coverage and
unavailable checks belong in status.md. Public deployment remains a separate gate.
**Owners:** QA/integration coordinates; ML owner certifies scientific claims; backend/frontend owners supply automated coverage.  
**Source of truth:** [TRD.md](TRD.md) API, [ML_RESEARCH.md](ML_RESEARCH.md) methodology, [APP_FLOW.md](APP_FLOW.md) UX; active [slice-spec.md](slice-spec.md).

## 1. Test philosophy

“App runs” is not equivalent to “credit-risk predictions are valid.” A release requires evidence at **four independent layers**: (1) dataset/cohort and leakage research; (2) saved model reliability and calibration; (3) API / finance / user-interface functional correctness; and (4) public deployment usability/security. No fake scores, invented evaluation results, silent replacement of an unavailable model, or test-set tuning.

**Test types:** unit, property/boundary, API contract, model serialization parity, scientific evaluation, component, integrated E2E, deployment smoke, ethics/claim checks, basic performance and data-handling review. Use **fictional applicant data** for automated API/E2E tests; use historical funded rows only in authorised offline research with usage terms respected.

**Evidence states:** `PASS` (executed with verifiable result), `FAIL` (executed and failed), `BLOCKED` (dependency absent), `NOT_RUN` (not executed), `NOT_APPLICABLE` (why). A passing mock test is not proof that deployed inference works.

## 2. Traceability matrix

| Requirement | Test IDs | Applies to slice |
|---|---|---|
| P-01 inputs and semantics | VAL-01…VAL-08, UI-01 | S0–S4 |
| P-02 invalid request handling | API-04…API-09 | S0/S3 |
| P-03 real model result | SCI-05, API-01, SER-02 | S2/S3 |
| P-04 policy/risk separation | FIN-07, API-03, UI-02 | S3/S4 |
| P-05 disclosure and uncertainty | ETH-01…ETH-04 | S4/S8 |
| P-06 public URL | DEP-01…DEP-04 | S4/S8 |
| P-07 evidence coverage | CI-01, complete gate | All |
| P-08 stability | STAB-01…STAB-12 | S5 |
| P-09 evidence priority | EVID-01…EVID-12 | S6 |
| P-10 alternatives | ALT-01…ALT-10 | S7 |
| P-11 explainability | EXPL-01…EXPL-03 if added | P1/P2 |
| P-12 report | REP-01…REP-06 | S7 |
| P-13 model report | SCI-01…SCI-12 | S1/S2 |
| P-14 rejected selection note | SCI-11, ETH-03 | P2 |

## 3. Scientific and dataset gates — never waive for a real-model demo

| ID | Test | Required proof |
|---|---|---|
| SCI-01 | Raw source identity and licence | Dataset URL/version, archive SHA-256, usage decision, file schema |
| SCI-02 | Exact cohort | `term=36`, origination year 2011–2014 and statuses Fully Paid/Charged Off => expected 320,563 **before extra cleaning**, or documented reconciled difference |
| SCI-03 | Label class counts | Fully Paid=278,468; Charged Off=42,095 in audited precleaned cohort; class map `0/1` saved |
| SCI-04 | Leakage whitelist | Feature list exactly 11; no `loan_status`, `int_rate`, `grade`, payment/recovery fields; split-only `issue_d` not entered as predictor |
| SCI-05 | Temporal isolation | 2011–12 train/development, 2013 validation/calibration, 2014 untouched test, with transforms fitted only to allowed data |
| SCI-06 | Missingness | Employment missing → Unknown; utilisation missing → train-fold median plus indicator; required blank FICO does not become a fake valid score |
| SCI-07 | Outliers and categories | Evidence of selected-cohort quantile/vocab/sentinel/duplicate checks, reasoned decisions about exclusion/capping and model support |
| SCI-08 | Model comparison | Constant/prevalence, logistic and XGBoost (unless explicitly blocked); comparable split, target, features and metrics |
| SCI-09 | True evaluation | ROC-AUC, AP, Brier, log loss, reliability plot, class counts, threshold confusion matrix; confidence intervals if calculated; no invented “95% accuracy” |
| SCI-10 | Calibration integrity | Calibrator fit without using 2014; no misuse of 2013 calibrator-fit metrics as unbiased test; final test once after freeze |
| SCI-11 | Generalisation limitations | Funded/resolved only; rejected outcomes unknown; US USD and 2011–2014; model maturity/censoring caveat; no India claim |
| SCI-12 | Reproducibility | Environment/dependency versions, random seeds, manifest feature order/class mapping, model SHA, saved results rerunnable on approved data |

**Scientific stop condition:** if exact source/year counts change, post-decision predictor found, or calibration invalid, block scientific release. Do not “repair” by deleting the discrepancy from documentation.

## 4. Finance and feature-validation tests

| ID | Input / operation | Expected result |
|---|---|---|
| FIN-01 | P=$15,000, nominal APR=12%, 36 months | EMI approximately **$498.214647**, round to $498.21 for display only |
| FIN-02 | P=$15,000, r=0, 36 months | EMI = $416.666…, total interest = 0 |
| FIN-03 | P=$15,000, annual income=$60,000, existing debt=$1,000/mo | `dti=20` percentage points, not 0.20 |
| FIN-04 | FIN-01 + FIN-03 | combined burden ≈ 29.9643%; proposed EMI excluded from model DTI |
| FIN-05 | Income shock -10%, fixed existing debt | annual=$54k, monthly=$4,500, DTI≈22.2222%; same 36-month EMI |
| FIN-06 | Same rate/term, amount increased | EMI increases; total interest nonnegative, total payment = EMI × n |
| FIN-07 | Combined burden >40% | Policy REVIEW as demonstration guideline; no forced real loan rejection |
| FIN-08 | P=0 or negative, term=0, APR<0, NaN/Inf | Explicit errors; never zeroed silently |
| FIN-09 | DTI=20, annual=$60k, existing debt=$800 | Cross-field inconsistency >0.5 percentage point gives 422; no automatic overwrite |
| FIN-10 | DTI absent and existing debt present | Server derives equivalent percentage-point DTI; records derivation source |

| ID | Validator | Expected result |
|---|---|---|
| VAL-01 | `term_months=60` for primary model | 422 or policy-defined unsupported response; **no 36-month risk** |
| VAL-02 | Missing `fico_range_low` | Draft accepted; risk WITHHELD, not 0% or assumed 680 |
| VAL-03 | Missing `emp_length` | Explicit Unknown handling with caveat; not “0 years” |
| VAL-04 | Missing `revol_util` | Train-only median/flag path with caveat; no frontend default |
| VAL-05 | `delinq_2yrs=0` | Valid zero, not treated as missing |
| VAL-06 | `annual_inc=-1` or malformed numeric string | 422 typed/semantic validation |
| VAL-07 | FICO outside 300–850 | Reject as invalid; no clipping to limit |
| VAL-08 | DTI percentage points vs fraction | UI/API explicitly represent `20` as 20%; no accidental ×100 conversion |

Exact product amount bounds are **pending development-cohort support audit**. Tests derive them from the manifest, not guesses.

## 5. API and integration tests

| ID | Request / setup | Expected |
|---|---|---|
| API-01 | Complete fictional applicant + real loaded model, POST `/api/v1/assess` | 200, `risk.AVAILABLE`, actual finite score in [0,1], correct class/model version |
| API-02 | Missing FICO | 200, `risk.WITHHELD`, probability null, evidence request |
| API-03 | Any real risk output | Eligibility checks independent of classifier `Approve` threshold |
| API-04 | Negative income | 422 with actionable field error |
| API-05 | DTI/debt mismatch | 422; deterministic cross-field message |
| API-06 | Unknown/novel category and valid missing employment | Documented safe handling; no silent mapping to a known class |
| API-07 | Model missing or manifest SHA mismatch | Health signals unavailable; score endpoints 503 |
| API-08 | Excess scenarios or malformed JSON | 422, or 413 if oversized; never crash |
| API-09 | `GET /api/v1/metadata` | Exact feature order, 36-month term, USD, 12% APR, 40% guideline, versions, support ranges |
| API-10 | Concurrent valid requests | No shared mutable applicant state or request mixing |
| API-11 | Postman local smoke | Health, metadata, valid and invalid assess hit real Uvicorn process |
| API-12 | Response contract snapshot | Names and enums match `TRD.md`, frontend, OpenAPI |

Until model training, API-01 is **BLOCKED** rather than satisfied by mock predictions. Unit mocks are allowed but must be labelled and tested separately from actual E2E.

## 6. Stability Lab tests

| ID | Scenario | Expected |
|---|---|---|
| STAB-01 | Zero change to valid baseline | Same p and policy (deterministic tolerance), no flip |
| STAB-02 | Income -10%, existing debt fixed | DTI and income recomputed as FIN-05; bureau unchanged |
| STAB-03 | Amount reduced within support | Real model re-scoring and EMI; no assumption risk decreases |
| STAB-04 | Model p changes | `delta_pp = 100*(scenario_p-baseline_p)`; correct sign and units |
| STAB-05 | Policy crosses burden guideline | `policy_flip` reflects actual changed status |
| STAB-06 | Scenario out of support | Warning/refusal, no unsupported normal score |
| STAB-07 | Current single-scenario submission and replacement | One bounded `/assess` request per comparison; abort/invalidate superseded client work; no implemented batch route |
| STAB-08 | Missing required evidence or financial anchor | WITHHELD/unavailable risk remains null; finance only where supported; no assumed zero debt or fabricated delta |
| STAB-09 | Fictional runtime/direct-model parity | Actual recorded baseline/scenario outputs agree with trusted frozen-model inference; no held-out-data access or portfolio flip-rate claim |
| STAB-10 | Explicit hypothetical DTI | Backend derives replacement debt from scenario income; original debt is not added again |
| STAB-11 | Zero-change / loan-only with accepted DTI/debt tolerance | Exact original financial pair and unchanged features preserved; no silent rebasing |
| STAB-12 | Edits/reset/expiry/navigation/version change and unsafe returned text | Stale work cannot render; scenarios remain page-local; safe text and accessible comparison/empty/error states |

The earlier 12-scenario `/stability` batch is a future design, not an implemented
S5 route; any later batch requires separate validation/caps. The original
held-out 2014 stability benchmark is **deferred / NOT RUN** under the owner's
sealed-holdout restriction. S5 runtime parity and synthetic tests are functional
evidence, not a new scientific evaluation.

## 7. Evidence Priority: deterministic decision-impact policy

| ID | Test | Expected |
|---|---|---|
| EVID-01 | Complete supported fictional profile | `SUFFICIENT`, no invented gaps, nine required normalized inputs present; presence is not accuracy or approval |
| EVID-02 | Missing FICO plus optional employment/utilisation | FICO blocking finding before optional informational notes; actual assessment risk remains WITHHELD |
| EVID-03 | Incomplete financial facts | Correct affected EMI/burden/eligibility dependencies; no guessed income/debt and no double-counting |
| EVID-04 | Multiple findings | Blocking before review before informational; unavailable financial-output count then canonical feature order and issue code resolve ties deterministically |
| EVID-05 | Same validated input/model/policy | Same complete ordering, finite item bound and no model inference or candidate sampling |
| EVID-06 | Unsupported category or numeric support limit | Category withholding differs from numeric review; exact backend support finding and correction action, no clipping |
| EVID-07 | Malformed/invalid/inconsistent request | Strict 422 unchanged; 64KiB bound and content type enforced; never a successful rank from silently corrected input |
| EVID-08 | Model/policy/context mismatch or service failure | Honest 409/503, timeout/malformed recovery and no fabricated successful list |
| EVID-09 | Direct load, refresh, reset, worker loss or expiry | Recompute only recoverable current inputs, otherwise empty; no false restoration or durable manual-profile storage |
| EVID-10 | Concurrent/replaced/expired request or page exit | Abort/invalidate stale work; old evidence cannot replace newer context |
| EVID-11 | Accessibility and unsafe text | Labels, focused correction/errors, live announcements, keyboard/mobile layouts and inert text rendering |
| EVID-12 | Fictional correction and cross-slice regression | Correct field link and actual reassessment; complete S4 assessment and S5 Stability suites stay functional |

**Scientific boundary:** the owner-approved method is
`decision-impact-policy-v1`, with evidence policy `evidence-impact-v1`.
Its dependency/effect ordering must be tested independently and exercised through
real fictional browser-to-FastAPI cases. `risk_evidence_status=READY` and
`prediction_not_run:true` must never be rendered as a new risk prediction.
No FICO/income/debt guesses, quantitative importance weights or estimated risk
impacts are generated. The original ML_RESEARCH section 8 masked-data sensitivity
benchmark remains **deferred / NOT RUN**; synthetic correctness tests do not
prove value-of-information or acquisition superiority. Do not reopen the holdout.

## 8. S7 finance-only alternatives and printable report tests

| ID | Test | Expected |
|---|---|---|
| ALT-01 | Requested USD 15k, explicit minimum need USD 9k | At most three unique supported amounts, strictly smaller and at/above need; expected deterministic set USD 13,500 / 12,000 / 9,000 |
| ALT-02 | Boundary, unsupported, sub-cent or duplicate candidate | Correct floor/ceiling-to-cent rule, positive/support/need filters and no silent extrapolation |
| ALT-03 | Original/alternative finance | EMI, debt, burden, total interest/repayment and illustrative policy match the existing shared helpers at full precision |
| ALT-04 | Signed comparison values | Correct loan/payment/cost USD units and burden percentage points, null differences stay unavailable |
| ALT-05 | Minimum equals original or no valid supported smaller amount | Honest no-valid reason; no zero-loan or above-request solution |
| ALT-06 | Same APR/term and smaller amount | EMI/cost arithmetic is consistent; less financing shown as a tradeoff, no financially optimal/approval recommendation |
| ALT-07 | Any alternative | `prediction_not_run:true`, risk NOT_COMPUTED, no pipeline prediction/candidate probability, causal claim or false WITHHELD label |
| ALT-08 | Invalid request/minimum, extra candidates or stale context | Strict type/range/consistency/JSON/body bounds and 422/409/503 as documented; no guessed inputs |
| ALT-09 | Missing FICO versus missing finance | Original assessed risk can remain WITHHELD; candidate finance follows known inputs. Partial finance gives genuine EMI-only/null burden/REVIEW, not zero debt |
| ALT-10 | Complete requests repeated/concurrent | Stable descending candidates and unmodified original/other fields; no cross-request mutation |
| ALT-11 | Browser timeout/offline/malformed/retry/newer request | Clear feedback and stale-response invalidation; no fallback comparisons |
| ALT-12 | S4–S6 regression | Existing assessment, S5 finance/sensitivity and S6 ranking/validation remain functional |
| REP-01 | Current original and genuinely computed sections | Same source input/response values, model/policy context and section timestamps; no new inference |
| REP-02 | No original or only unassessed draft | Honest empty/recovery state; no polished invented assessment |
| REP-03 | Original WITHHELD/missing evidence | Null risk stays WITHHELD; actual completeness/findings and next actions remain distinguishable from high risk |
| REP-04 | Genuine S5 sensitivity available | Actual recorded scenario/deltas with correct units and noncausal caveat; no uncomputed zero-change placeholder |
| REP-05 | Genuine S7 alternatives available | Actual financial comparison and stated need retained; candidate risk explicitly not computed |
| REP-06 | Missing/expired/stale/lost optional section | Explicit section availability message, never old values silently treated as current |
| REP-07 | Section context, TTL, copied workspaces and reset | Only bounded current-context volatile sections accepted; source/model/policy change, expiry or reset invalidates them and pending writes |
| REP-08 | Unsupported worker/browser refresh/navigation | Honest empty or missing section; exact-fictional session fallback contains only its original permitted workflow data |
| REP-09 | Browser Print / Save as PDF action | Accessible button opens actual browser printing; no external transmission or PDF-generation dependency |
| REP-10 | Print stylesheet/preview | Navigation and controls removed; readable headings, tables, evidence, missing-section messages, assumptions and limitations with suitable page breaks |
| REP-11 | Desktop/mobile, keyboard and unsafe API/applicant text | Responsive legible six-page UI, visible focus, descriptive controls and safe inert text rendering |
| REP-12 | Scientific and privacy claims | Historical US/USD/36-month scope, illustrative 12% reducing balance/40% guideline, fees excluded, no approval/audit certification; no durable manual profiles or report database |

These are functional finance/report tests, not a new loan-product, model-risk or
acquisition benchmark. Source records, print-review screenshots and any generated
PDF are local review artifacts outside tracked project files. Safari/Firefox
coverage limits must be stated honestly; the comprehensive browser sweep belongs
to separately authorized S8 release work.

## 9. Explainability checks (only if feature implemented)

- **EXPL-01:** Real selected model and compatible explanation library; correct mapped encoded feature names and log-odds/probability scale.
- **EXPL-02:** Model attribution corresponds to **exact same input/model version** as displayed score, no static decorative charts.
- **EXPL-03:** Explanation describes association/model contribution, not causal reason or lender policy denial. If SHAP is unavailable, accurately display policy reasons only.

## 10. UX, deployment, security and ethical gate

| ID | Check | Expected |
|---|---|---|
| UI-01 | Complete application | USD/year, USD/month, DTI percentage points, FICO explained |
| UI-02 | Assessment | Policy vs model risk vs affordability visibly distinct |
| UI-03 | Missing input | WITHHELD, actionable field label, no 0% fallback |
| UI-04 | Change scenario | Previous scenario result cleared/marked stale |
| UI-05 | Mobile/keyboard | Usable inputs; visual chart textual equivalent |
| UI-06 | Timeout/503 | Retry action and no fake result |
| DEP-01 | Backend public URLs, after separate deployment approval | `/readyz` 200 only with trusted loaded model; compatible `/health`, metadata and real fictional parity tested externally; `/docs` remains local opt-in only |
| DEP-02 | Frontend public URL | Loads externally and calls actual public API |
| DEP-03 | Fictional E2E case | UI result matches independent direct API response |
| DEP-04 | Cold-start test | UI explains wake-up delay rather than using placeholder scores |
| SEC-01 | Repository secrets scan | No real borrower rows, `.env`, API tokens or IDs |
| SEC-02 | Artifact check | SHA/manifest valid; no untrusted pickle loading |
| SEC-03 | Logging/errors | No full financial profiles logged; no debug stacktrace to client |
| DEP-05 | S8 one-origin production server | All six exact pages/assets and existing APIs function; unknown/private/source/traversal/symlink paths denied; no repository-root static mount |
| DEP-06 | Missing/invalid private runtime bundle | Readiness 503 or launcher fails closed; original loader and exact Python/version/hash gates preserved; no fallback score |
| DEP-07 | Historical S8 container evidence | Preserve dated evidence in the archived S8 runbook; container machinery is not required by current local startup |
| DEP-08 | Future private hosted provisioning | Separate review/approval required; retain SHA-before-deserialization and no model bytes in source/static/logs; do not assume arbitrary Joblib fits provider text-secret limits |
| DEP-09 | Startup/resource/provider assessment | Separate measured local startup/RSS from published host capacity; report Linux-build, cold-start and paid-plan limits rather than assuming parity |
| SEC-04 | Production headers/cache/limits | CSP permits real module worker/fonts/Fetch/print without broad allowances; API/page/worker no-store, safe asset caching, sanitized failures and bounded concurrency |
| ETH-01 | UI/report | US historical funded-loan cohort; no actual lender approval |
| ETH-02 | Finance | 12% illustrative nominal annual reducing-balance, fees excluded |
| ETH-03 | Selection | Rejected != default; no naive approval rate from archive counts |
| ETH-04 | Causal wording | “model sensitivity” not “proven risk reduction” |

## 11. Test commands and environments

Current academic cleanup and preserved S4–S9 verification commands are below. Their presence is not a
claim of execution; record actual results and environment in status.md.
Use the reviewed pinned specifications with native Python 3.13.3, and the
local same-origin setup in frontend/README.md.

After `setup_local.py`, use the prepared environment rather than a copied one.
Node is required for JavaScript tests, not for running the application.

The normal frozen Logistic demonstration does not require XGBoost native-library
setup. The complete suite also exercises optional historical XGBoost training:
on macOS that test coverage needs OpenMP (`brew install libomp` when using
Homebrew); on Windows it may need the matching official
[Microsoft Visual C++ Redistributable](https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist)
if absent. CI installs the macOS research-test prerequisite. These are research/
full-suite prerequisites, not required steps for the ordinary demo setup/run.


macOS/Linux:

```bash
.venv-revive/bin/python -m pytest backend/tests machine_learning tests/frontend -q
node --test tests/frontend/*.test.mjs
.venv-revive/bin/python -m ruff check backend machine_learning local_execution tests/frontend
.venv-revive/bin/python -m pip check
```

Windows PowerShell:

```powershell
.\.venv-revive\Scripts\python.exe -m pytest backend/tests machine_learning tests/frontend -q
node --test tests/frontend/*.test.mjs
.\.venv-revive\Scripts\python.exe -m ruff check backend machine_learning local_execution tests/frontend
.\.venv-revive\Scripts\python.exe -m pip check
```

Use synthetic fixtures for the automated suite. Separately verify fictional
browser/API/direct-model parity only with the trusted hash-verified frozen
artifact. Do not reopen the consumed 2014 holdout for functional checks or S9 research.

Maintain a **fast synthetic CI suite** that runs without Kaggle data and a **separate offline scientific test suite** that requires locally authorised raw/derived data. Mark unavailable tests BLOCKED or NOT RUN rather than replacing data with fabricated values. Record exact Python/dependency versions, git SHA, model SHA, dataset hash and commands.

### Academic cleanup and preserved research verification

| ID | Check | Expected |
|---|---|---|
| CLEAN-01 | One local startup | `python local_execution/run_app.py` serves six pages/seven experiences and FastAPI on loopback port 8000 |
| CLEAN-02 | Browser/Postman integration | Relative same-origin calls, genuine frozen inference, unchanged validation/WITHHELD/finance/error semantics |
| CLEAN-03 | Static/privacy boundary | Explicit pages/assets only; model/data/source/private paths denied; no financial access logs or durable manual profiles |
| CLEAN-04 | Clear source organization | Updated imports and feature/function walkthrough; no stale current launch/runtime configuration |
| CLEAN-05 | Documentation/archive | Nine root authorities retained; historical snapshots preserved with working links; no obsolete active nested AGENTS |
| CLEAN-06 | Integrity/regression | Exact dependency pins, frozen model/artifact hashes and consumed holdout preserved; full suites/lint/dependency/Git checks |
| GUIDE-01 | Finder/File Explorer navigation | Exactly one plain UTF-8 00_FOLDER_GUIDE.txt per source folder; accurate immediate entries/key functions; no private/generated-folder traversal |
| GUIDE-02 | Source comments | Purpose and financial/privacy constraints explained without changing calculations, API shapes or frozen-model behavior |
| SETUP-01 | Native setup | Exact Python 3.13.3, pinned dependencies and clear macOS/Windows commands; actual OS coverage reported separately |
| SETUP-02 | Private bundle import | Only independently hash-approved frozen serving bytes accepted before deserialization; no untrusted download, path escape or private-file commit |
| SETUP-03 | Source-only pull | Honest unavailable guidance until the owner supplies the private bundle; no fallback model or fabricated score |
| RES-01 | Research data boundary | Only approved development/validation inputs; no holdout read or evaluation-register mutation |
| RES-02 | Preprocessing/calibration/stacking | Development-only base/meta fitting and fold preprocessing; disjoint 2013 calibration/selection; shuffled stratified OOF not labelled chronological |
| RES-03 | Reproducibility and metrics | Fixed protocol/environment/input hashes; measured ROC-AUC/AP/Brier/calibration; reused-selection limitations |
| RES-04 | Isolation | Experimental output ignored/private; frozen application estimator unchanged and no new cleanup training |

Use clearly labelled synthetic fixtures for automated workflow tests. The prior
real S9 comparison remains dated exploratory evidence, not a new cleanup
experiment or independent final test. Record unavailable coverage as NOT RUN;
never alter frozen pins to make optional work appear successful.

Current cleanup acceptance separates API and live-browser evidence. Actual
one-process HTTP/Postman and automated UI results belong in status.md. If browser
navigation permission is declined or unavailable, direct HTTP page loads are not
live visual, refresh/navigation or print-preview coverage; mark those NOT RUN.
No screenshot claim may substitute for an unperformed browser check.

## 12. Performance goals and recorded local measurements

| Endpoint | Warm P95 goal | Conditions |
|---|---|---|
| `/api/v1/assess` | Under 3 seconds | Real model loaded, excludes host cold start |
| S5 scenario via `/api/v1/assess` | Existing assess target above | One selected scenario per comparison; no current batch route |
| `/api/v1/evidence/priority` | Under 8 seconds | One validated application; at most 24 findings; deterministic rules and zero candidate/model calls |
| `/api/v1/alternatives` | Under 5 seconds | One original plus at most three finance-only supported smaller amounts; no candidate model calls |

Collect at least 30 warm requests per endpoint in a consistent environment, report median/P95 and hosting details. Cold-start latency is separately visible.

S8 executed 30 fictional requests per endpoint at concurrency four in the local
512MiB/0.5-CPU Linux amd64 container under emulation. Median/P95 and startup/memory
observations are recorded in [status.md](status.md) and
[docs/s8-deployment.md](docs/FUTURE_HOSTING.md). All three measured local P95 goals
passed. This does not establish a hosted SLA, sustained-load certification or
public cold-start performance; those checks remain NOT RUN until deployment
approval and actual on-host verification.

## 13. Required slice exit criteria

- **S0:** contracts, finance functions, synthetic fixtures and CI green; no fake model.
- **S1:** reconciled source/counts, outlier/duplicates, feature-timing audit.
- **S2:** real trained model/calibration or honest block, manifest, untouched 2014 metrics.
- **S3:** real `/assess`, health/metadata, Postman and API tests.
- **S4:** three locally served HTML pages with a working browser frontend form→real API risk/policy display, 422/503/timeout handling, responsive keyboard navigation and stale-result invalidation. Kaggle publication and public deployment are separate later approval gates.
- **S5:** functional `stability.html` using genuine `/assess` results, fixed-debt/explicit-DTI consistency, immutable baseline, correct USD/pp deltas, warnings/null states, responsive accessible UI and stale-response/privacy protection; fictional direct-model parity without reopening holdout data.
- **S6:** explicitly labelled deterministic decision-impact policy, exact bounded ordering/dependency tests and genuine fictional API/UI findings with reasons, sources, affected outputs and correction actions; honest readiness/withheld/support/error/privacy states. No empirical sensitivity-acquisition or value-of-information claim.
- **S7:** explicit minimum need, deterministic supported smaller 36-month finance-only comparisons with shared-helper parity, honest partial/no-valid states and tradeoffs; genuine current-source report sections or explicit availability limits, volatile privacy/context guards and verified browser print preview/action.
- **S8 local readiness:** concrete production package/private provisioning, full regression/security/privacy checks, actual fictional production browser/API and HOD/print rehearsal, provider capacity/cost assessment and explicit unavailable build/host coverage. Public deployment and external URL checks require separate owner approval; do not claim them complete from local results.

- **Academic cleanup / S9 research preservation:** one local entry point, clearer source organization, genuine fictional integration, complete regression, unchanged protected artifacts, preserved exploratory results and honest hosting limitations. Stop for owner review.

## 14. Recorded test-run template

```text
TEST RUN: YYYY-MM-DD HH:MM UTC
Commit / branch:
OS / Python / library versions:
Model hash and dataset source (if applicable):
Command actually executed:
PASS: __   FAIL: __   SKIP: __
Console/CI evidence link:
Measured scientific metrics (if relevant):
Public URLs tested (if relevant):
Defects and follow-up:
Gate owner / approval:
```

**Do not turn this planning table green merely because an agent reports success.** Evidence belongs in `status.md`, committed logs, or recorded CI results.

## Faculty submission roadmap

Deadline: November 21, 2026. The submission requires a verifiable Kaggle Models URL and version. The live prediction API URL is separate. See docs/s3.5-academic.md.

Verify the Kaggle URL, version, access and downloaded digests after publication. For S4 verify direct page loads, keyboard and responsive navigation, Fetch error states and stale-result invalidation, and a fictional browser-to-API assessment. If origins differ, test preflight from the actual frontend origin. Confirm the distinct Kaggle and API URLs in the handoff.


## Local Review Records verification

Install the optional dependencies in backend/requirements-review.txt and provision the dedicated loopback MySQL server before running backend/tests/test_review_records.py. Its live integration check skips when the dedicated configuration is absent. The existing suites remain independent of that MySQL server. Run tests/frontend/review-records.test.mjs for the UI controller, safe rendering and Fetch behavior. See [setup and evidence commands](docs/REVIEW_RECORDS.md).
