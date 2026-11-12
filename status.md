# REVIVE — Project Status and Decision Log

**Document ID:** REVIVE-STATUS-001 | **Version:** 1.0 | **Last update:** 2026-11-11  
**Phase:** S0 AND S1 COMMITTED; S2 SYNTHETIC IMPLEMENTATION.
**Active slice:** **S2 — synthetic model training and calibration**.
**Evidence:** The initial planning dashboard is preserved below. See §10 for current S1 evidence.

## 1. Status dashboard

| Workstream | Status | Evidence / next requirement |
|---|---|---|
| Problem statement and scope | **Scoped** | Loan eligibility + historical repayment/charge-off risk, Stability, Evidence, Alternatives; see PRD |
| Dataset aggregate profile | **Audited aggregate** | User-provided scanned profile ZIP; 2,260,701 accepted; 27,648,741 rejected |
| Cohort year/term/status counts | **Audited aggregate** | `cohort_audit.csv`, preliminary 320,563 resolved 36-month loans, 2011–14 |
| Cohort feature null and invalid checks | **Audited limited tests** | `REVIVE_Feature_Quality.csv`: 11 candidate features; employment missing 16,925; utilisation missing 181 |
| Source licence/snapshot confirmation | **OPEN — GATE** | Verify original archive provenance/rights and actual observation cutoff |
| Outliers, duplicates, sentinel/category audit | **OPEN — GATE** | Full raw-data check, selected cohort, per-year distributions |
| Final time-of-decision feature provenance | **Provisional** | 11 shortlisted; especially listed `loan_amnt` and historic DTI conventions |
| Modelling population/protocol | **Proposed/frozen for experiments** | 36m 2011–14; dev 2011–12, 2013 validation/calibration, 2014 untouched test |
| Saved calibrated risk model | **NOT STARTED** | No model artifact or measured calibration result exists in planning pack |
| ML performance report / selected threshold | **NOT STARTED** | No ROC-AUC, AP, Brier, or threshold yet |
| FastAPI app endpoints | **NOT STARTED** | Routes specified in TRD; professor demo code is unrelated churn example |
| Streamlit UI | **NOT STARTED** | Experience specified in APP_FLOW |
| Decision Stability Lab | **NOT STARTED** | Design and tests specified, no actual scenario ML result |
| Evidence Priority engine | **NOT STARTED** | Masked held-out benchmark needed before claim of intelligent ranking |
| Responsible Alternatives engine | **NOT STARTED** | Formula/policy designed, code/tests not run |
| Public deployment | **NOT STARTED** | No project API or frontend URL exists yet |
| Nine planning documents | **DRAFTED FOR TEAM REVIEW** | PRD, TRD, ML Research, App Flow, Plan, Agents, Active Slice, Testing, Status |

## 2. Project facts and recorded decisions

| ID | Decision | Evidence / authority | Status |
|---|---|---|---|
| ADR-001 | Rename/simplify REVIVE X → **REVIVE**, no chatbot/digital twin requirement | Team discussion; PRD | Selected |
| ADR-002 | Historical research and app values in **USD**, FICO; no unvalidated INR/CIBIL inference | Original US source; PRD/ML | Selected |
| ADR-003 | Model target `Charged Off=1`, `Fully Paid=0`; other statuses excluded from first binary study | Cohort audit; ML protocol | Proposed, maturity caveat retained |
| ADR-004 | Primary population **2011–2014, 36-month resolved**; 320,563 precleaned records | Cohort CSV | Selected for initial experiment; raw reconciliation gate |
| ADR-005 | Development 2011–12, validation 2013, final test 2014 | ML design | Proposed/locked to prevent test peeking |
| ADR-006 | 11 features; `term=36` request metadata; no lender-set `int_rate`, grades, installment | Feature definitions and limited quality audit | Provisional until source timing gate |
| ADR-007 | Missing `emp_length` = Unknown; `revol_util` = train-median + missingness flag | Selected cohort missingness audit | Proposed pipeline behaviour |
| ADR-008 | Missing key applicant/bureau evidence → model `WITHHELD`, **never invented default** | TRD, PRD | Contract selected |
| ADR-009 | Model DTI is existing-obligation percentage points; policy burden adds proposed EMI separately | Lending field definition + product convention | Contract selected, nuanced historical definition disclosed |
| ADR-010 | Alternative EMI at **illustrative 12% nominal APR** reducing balance; **40%** burden review guideline | Team design; not RBI or lender law | Selected demonstration assumptions |
| ADR-011 | Fixed 36-month candidate term for risk scoring; other tenors are EMI-only if ever shown | Cohort limitation | Selected |
| ADR-012 | Real Logistic Regression and XGBoost comparison; pick by actual calibrated results | ML design | To evaluate; no preselected winner |
| ADR-013 | Distinct API endpoints under `/api/v1`, saved trusted Joblib model; Streamlit UI | Professor deployment pattern; TRD | Design selected |
| ADR-014 | No causal risk reduction claim for amount/income what-ifs | Observational dataset limitations | Selected |
| ADR-015 | Evidence ranking must outperform/meaningfully compare with baselines; otherwise honest checklist | Research method; ML protocol | Gate selected |
| ADR-016 | No final automated loan approval; outcomes are illustrative policy/risk support | PRD | Selected |

## 3. What has actually been verified from user reports

1. The uploaded full-profile scan reports 2,260,701 accepted and 27,648,741 rejected records; rejected records have no observed subsequent repayment label.
2. Standard resolved: 1,076,751 fully paid and 268,559 charged off, across all years and tenors, for **1,345,310** standard resolved records.
3. 36-month 2011–2014 resolved: **278,468 fully paid + 42,095 charged off = 320,563**, historical selected-cohort charged-off share approximately 13.13%.
4. In the selected 11-feature audit, **16,925** employment-length nulls and **181** revolving-utilisation nulls; the checked selected-cohort rules reported **zero** nonpositive incomes, negative DTIs or FICO values outside 300–850.
5. **Not verified:** full numeric distributions, all valid category mappings, duplicates, raw observation cutoff, true final default horizon, protection against selective labels, calibrated risk quality, deployment or ranking performance.

These items are **research context**, not proof that the model or app exists. See `ML_RESEARCH.md` for precise methodology and limitations.

## 4. Archived S0 checklist

1. [ ] Assign four team owners and integration lead; use the approved Python 3.13.3 runtime.
2. [ ] Create GitHub repo structure and copy nine planning docs to `docs/`.
3. [ ] Implement `backend/app/schemas.py` according to TRD.
4. [ ] Implement deterministic `backend/app/finance.py` and validate expected $15,000/36-month/12% EMI.
5. [ ] Add fictional applicant JSON fixtures and tests, verify null-vs-zero handling.
6. [ ] Configure Ruff, pytest and CI so raw CSV isn't required.
7. [ ] Review code/test results, record commit and mark S0 PASS or BLOCKED.
8. [ ] Integration owner activates S1 in `slice-spec.md` only after S0 is accepted.

**Do not start S2 training or S3 claim of working FastAPI prediction before scientific data and model gates pass.**

## 5. Open blockers and risks

| ID | Risk | Severity | Resolution / accountable owner |
|---|---|---|---|
| R-01 | Licence/snapshot observation date uncertain | High | ML/integration verify original source before publishing raw training-derived records |
| R-02 | Resolved-only historical label introduces maturity/selection bias | High | ML report by cohort/term, label definition and limitation; do not claim fixed 12-month PD |
| R-03 | Listed amount may reflect lender adjustments | Medium | ML document time-of-decision approximation and interpret scenario predictions cautiously |
| R-04 | DTI formula may not match ordinary consumer self-reported expenses | High | Backend validate existing-payment convention and frontend explanatory unit hints |
| R-05 | Strong deployment model may be large or mismatch runtime | Medium | Pin versions, hash artifact, test Render model load/cold-start before release |
| R-06 | Four agents may build divergent schemas | High | TRD + AGENTS + active slice + PR reviews; one schemas owner |
| R-07 | Evidence ranking may lack demonstrated benefit | High | S6 masked held-out benchmark; transparent checklist fallback |
| R-08 | OOD or unsupported hypothetical scenarios | High | Manifest support boundaries and warning/withheld policy, measured tests |
| R-09 | Real-person financial privacy if deployed publicly | High | Fictional demos only, no PII fields or server retention, minimal logs |
| R-10 | Team unfamiliar with XGBoost/calibration | Medium | Logistic baseline first, learning while implementing, deploy measured winner |
| R-11 | Deadline uncertain after earlier discussions | Medium | Explicit P0→P1 fallback and honest incomplete feature labels |

## 6. Decisions requiring actual team confirmation

- Who is the integration/merge owner, and who owns ML/backend/frontend?
- Python 3.13.3 is approved. The team still needs to confirm the long-term dependency-lock tool.
- Is the hackathon duration/working window **36 hours**, **10 days**, or another date? Previous discussions used both; **do not silently assume either**. The plan is ordered by technical dependencies, not invented due dates.
- Has anyone confirmed the original Lending Club source licence and exact observation cutoff?
- Have real lending-risk scores/metrics been produced? At creation of this file: **no**.

## 7. Change history

| Date | Change | Author/status |
|---|---|---|
| 2026-11-11 | Created nine-document planning pack with provisional scientific gates, S0 ready for review | Document preparation, no app implementation |

## 8. Progress update template (integration owner)

```markdown
### YYYY-MM-DD — S<N> work log
Owner(s):
Branch/commit/PR:
Work actually completed:
Files changed:
Tests actually executed and outcomes:
Dataset/model results (if any; link evidence):
Open bugs / blockers:
Changes to requirements or decisions (ADR ID):
Deployment URLs tested (if any):
Gate status: PASS / FAIL / BLOCKED / NOT RUN
Approved next active slice:
```

## 9. Next instruction for Codex/OpenCode

S2 is active. Follow the authoritative root `slice-spec.md`. The S0 checklist above and the `docs/` snapshots are historical.

## 10. S1 implementation evidence

S0 approval baseline: `2159470d73c59c36c28b9db6af895fd3c2156e21`.
The root slice specification is active. `docs/slice-spec.md` preserves the S0
specification from the approved commit.

The offline audit used `archive (2).zip`, member
`accepted_2007_to_2018q4.csv/accepted_2007_to_2018Q4.csv`, and wrote
`data/data_audit.json`. It streamed 2,260,701 records. Exact hashes are recorded
in the ignored report. The archive SHA-256 starts with `b412cf8d26e30a63` and
the uncompressed accepted member SHA-256 starts with `3eae03c28fd9d2e8`.

| Origination year | Fully Paid | Charged Off | Selected |
|---|---:|---:|---:|
| 2011 | 12,602 | 1,499 | 14,101 |
| 2012 | 37,567 | 5,903 | 43,470 |
| 2013 | 88,044 | 12,378 | 100,422 |
| 2014 | 140,255 | 22,315 | 162,570 |
| Total | 278,468 | 42,095 | 320,563 |

The exclusion ledger has 33 invalid or absent origination dates, 1,815,137
records outside the year window, and 124,968 outside the term within the year
window. No status exclusions occurred among rows inside both boundaries.
Selected rows had no repeated or missing loan IDs, 16,925 missing employment
values and 181 missing utilisation values. Development annual income reached
USD 7,141,778 and utilisation reached 104.4 percentage points. These were
retained. No cohort rows were capped or dropped after reconciliation.

Open review gates: independently tie the archive to a source version and
permitted usage, establish the outcome observation cutoff, and confirm feature
timing and historical DTI obligations with source documentation. The owner
must review these limitations before authorizing S2. S1 contains no modelling
or calibration results.

Verification on Python 3.13.3: `python -m pytest -q` passed 62 tests,
`python -m ruff check backend ml` passed and `python -m pip check` reported
no broken requirements. Two `python -m ml.build_dataset` runs with the
same archive and member published 320,563 rows each under ignored
`data/s1-splits` and `data/s1-repro`. SHA-256 matched for all three CSVs and
their audit report. Hosted CI was not run.

Pre-commit review fixes: the complete suite passed 87 tests, including four
Windows junction cases run with permission to create test junctions. Ruff,
`pip check`, `git diff --check` and output ignore checks passed. The real
archive audit and build were rerun into ignored `data/s1-review-audit.json`
and `data/s1-review-splits`. The cohort reconciled to 320,563 rows and SHA-256
matched the prior standalone audit, all split CSVs and the build audit report.

## 11. S2 synthetic implementation

S1 commit 4f7b06d is the S2 branch baseline. The active root specification
authorizes synthetic experiments and dependency checks. Real-data fitting
and evaluation remain blocked by unresolved source permission and require
explicit owner approval. See [S2 protocol](ml/S2_PROTOCOL.md).

The S2 pre-commit changes add separate local training and final-evaluation
grants, a local evaluation register, and CLI output restrictions. The real
source-use gate remains closed. See ml/S2_PROTOCOL.md for the grant fields,
operational limitations and pinned Joblib/NumPy warning.

The owner identified the displayed Kaggle CC0 license as source-use evidence.
Applicability to the audited archive and activation still need owner review.
Fixed approval paths, separate evaluation registers and atomic metrics
publication are implemented for synthetic verification.

## S2 closeout — 2026-11-12

The owner approved the frozen sigmoid-calibrated Logistic Regression model
for restricted educational and retrospective research demonstration.
Infrastructure commit: 81738eb7ccc0c38927cf2e0218ea1d158f22d53b.
The single 2014 evaluation completed under revive-s2-final-2014-2026-11-12.
The frozen manifest, model, authorization, register, and metrics are preserved
locally. See ML_RESEARCH.md and ml/model_card.md for results and limitations.
S3 is in planning and awaits approval of the active slice specification.
