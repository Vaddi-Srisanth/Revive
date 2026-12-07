# REVIVE — Project Status and Decision Log

## SDC-I faculty readiness — December 4, 2026

Credit Risk Evaluator guidance and the manual `REVIVE-DEMO-A` handoff are
prepared for owner review. See the [faculty walkthrough](docs/SDC_I_FINAL_REVIEW_DEMO.md).
The local launcher brought inference, Review Records and MySQL online.
After startup, the full Python regression run passed 505 tests and skipped
five Windows symlink checks. The JavaScript suite passed 244 tests. The local
browser rendered Applicant A at 15.54%, loaded the current Decision Report and
followed the local Review Records link. All three frozen artifact hashes matched.

## Local Review Records integration gate — November 20, 2026

Owner authorized a feature commit and local merge with a backup of b3eb46f. The review service remains separate on port 8001 and MySQL on 3307. The browser uses same-origin fetch and the original navigation exposes the local link only on loopback. Review Records includes links back to all six original pages and an in-page confirmation dialog.

Pre-merge evidence: 505 Python tests passed, five Windows symlink checks skipped, 44 existing Joblib/NumPy warnings. JavaScript reported 242 passed with a single test worker. Ruff, dependency consistency and diff checks passed. Real MySQL rollback and CRUD tests passed. The launcher verified and reused the three existing services without binding duplicate ports.

Chrome verified real token access, create, view, refresh, edit to IN_REVIEW, a second refresh retaining both the status and notes, and confirmed deletion. The deleted UUID was independently queried in MySQL and was absent. The Review Records page linked back to local Overview, where its outgoing link target was confirmed. Browser automation ended while trying to follow that outgoing link because the browser URL could not be verified at that moment. The target loaded independently and is also covered by the localhost-only navigation test. No local Postman Desktop run or new screenshots were produced after browser automation stopped.

Newman executed the new local CRUD collection with 10 requests and 17 passing assertions, the original local inference collection with 10 requests and 10 passing assertions, and the public collection with six requests and 27 passing assertions. The public review route returned 404 and unauthenticated local CRUD returned 401. A controlled shutdown of the dedicated MySQL instance returned 503 from review CRUD. Existing local and public inference stayed ready and Applicant A returned exactly 0.1553717735807111. MySQL was restored. All seven direct page routes returned 200.

## Local MySQL Review Records — November 20, 2026

Owner approved the separate local-only fictional persistence slice. Implemented on feature/mysql-review-records-crud at b3eb46f with uncommitted changes. No integration-owner closeout, push, merge, deployment, model changes or Kaggle actions.

MySQL 8.0.46 binaries provisioned a dedicated server on 127.0.0.1:3307. The existing MySQL80 service on 3306 was left alone. The review API uses a separate loopback app on port 8001, a local bearer token for all CRUD operations, and a restricted four-grant SQL user. Only fictional scenario labels, notes, workflow, UUIDs and timestamps are stored.

Verification:
- PASS: .venv-revive/Scripts/python.exe -m pytest backend/tests machine_learning tests/frontend -q -rs with OPENBLAS_NUM_THREADS=1 and OMP_NUM_THREADS=1. 505 passed, 5 skipped for Windows symlink permissions, 44 existing NumPy/Joblib warnings. Live MySQL test executed, including CRUD, separate app sessions, real rollback and unknown IDs.
- PASS: node --test --test-concurrency=1 tests/frontend/*.test.mjs, 240 passed. Default worker fan-out hit a Windows process-spawn error.
- PASS: Ruff, pip check and git diff --check.
- PASS: Real MySQL row survived a review API process restart. Dedicated MySQL shutdown returned reviews HTTP 503 while local and public inference stayed ready and returned exact Applicant A probability 0.1553717735807111. Windows memory pressure interrupted the first database restart. After reducing the dedicated instance footprint and adding bounded retries, the recovery check passed with the saved edit retained and deletion returning 204, then 404. The existing inference app and MySQL80 service were never stopped.
- PASS: Browser rendered the page, verified token-gated empty state, saved a fictional record, retrieved its notes, and saved an In review change. Browser automation ended at the confirmation step because it could not verify the active browser URL. Browser Delete confirmation acceptance was NOT RUN. The frontend controller test exercises both confirmation paths, and the browser-created test row was removed through the real authenticated API.
- PASS: All six original page routes returned HTTP 200. Public review route returned 404. The unchanged public Postman collection passed 6 requests and 27 assertions in Newman.
- PASS: Frozen Joblib SHA-256 0725261c57d40547ce3d603632f16c1ecb0593e6de5638d48304295b70fc04b5 and manifest SHA-256 4003c53f5f39212cd3a2f2e344d2a0eca67b9a885409b6385ac63dcb41166795 match before and after.

See docs/REVIEW_RECORDS.md for the faculty demonstration. Optional packages are confined to requirements-review.txt. No production schema or existing API contract changed.
## HOD organization and study packages — November 18, 2026

Prepared on `codex/hod-organization`. Owner has now approved committing the reviewed project and editable study documents and pushing them to the existing default `codex/academic-cleanup` branch; ZIP files and private artifacts remain excluded. The owner-approved roles are Srisanth (backend), Mahija (ML/data), Mahathi (frontend, beginner JavaScript support), and Sipivistha (product, integration and local execution).

Moved 26 existing source files into `machine_learning/`, `local_execution/` and `data/samples/`; preserved the private datasets, model bundle and scientific records in place. Expanded folder guides, code reading comments and actual-result explanations without changing model or finance formulas. The existing assessment HTML formatting was backed up and retained.

Verification: 493 Python tests passed (44 existing dependency deprecation warnings), 227 JavaScript tests passed, Ruff and pip check passed, offline setup validation passed. All 12 protected SHA-256 values remain unchanged. A genuine local FastAPI smoke test returned probability 0.1553717735807111, EMI $498.2146471927679 and combined burden 29.96429294385536 percent for the approved fictional fixture. Missing FICO correctly withheld risk while retaining available financial calculations.

Five editable Word study documents and four role-specific ZIPs plus one documents-only master ZIP are prepared. Each individual ZIP has source_code, that member's guide, and the identical common 210-question viva bank. Source extracts are study material, not standalone runnable distributions. Rendering and package checks are recorded outside Git. Mahija and Srisanth guides use accessible colour coding; Mahathi has a JavaScript beginner bridge.

NOT RUN: live browser navigation and application print-preview verification (saved browser permission denial), and new-layout native Windows/Linux CI (pending the newly authorized source push). HTTP/model/controller tests do not substitute for browser E2E. Hosting, publication and faculty approvals remain separate gates. Owner source-publication approval received; final staged checks precede the commit and fast-forward push. No deployment or model publication is authorized.

## Final-audit integration, flaky-test fix and research adjudications — November 15, 2026

PR #1 (`3342ea7` from `final-audit/revive-complete`) was merged into this
default branch after teammate review, with CI passing on all three operating
systems. The merge adds the six reviewed audit changes only:
feature-timing documentation, provenance clarification, two path
de-identifications, a README breakpoint correction and Windows symlink test
guards. No backend, frontend, model or training file changed.

The one Ubuntu-only intermittent Node failure (`s7-controller.test.mjs:63`)
was fixed structurally: the test now awaits a promise resolved directly by the
metadata callback instead of a bounded 100-iteration settle loop, with an
explicit 10-second failure if the callback never runs. Locally this gives
20/20 stable single-file runs and a 225/225 full-suite pass; CI re-verification
on this branch is recorded with this entry.

Research-owner adjudications recorded 2026-11-15 (documentation updates in
`machine_learning/data_dictionary_review.md` and `docs/data-provenance.md`):

- The five feature-timing findings (DTI era-dependent boundaries, historical
  $35,000 loan amount cap, observed 660 FICO lower boundary, extreme
  annual-income observation, rare home-ownership categories) are acknowledged
  as documented historical dataset observations and limitations. The formal
  feature-timing review gate remains OPEN pending independent review of
  feature definitions, prediction-stage availability and unresolved timing
  assumptions. No model, eligibility rule or evaluation change was made.
- The authoritative outcome-observation cutoff remains UNVERIFIED and is
  recorded as a research validity limitation. The observed March/April 2019
  maxima are field-specific empirical observations, NOT a verified global
  cutoff or guaranteed observation boundary.
- Upstream LendingClub rights adjudication stays OPEN pending faculty review
  under an interim private-academic-use risk control: keep the repository
  private; do not redistribute the raw dataset; do not publicly distribute
  derived model artifacts without appropriate review. This is an interim
  risk-control decision, not legal clearance or final adjudication.
- Faculty review is pending; target 2026-11-21. The overall provenance gate
  remains OPEN.

Release readiness: the end-to-end run that loads the private model and
produces a real prediction is pending owner supply of
`REVIVE_PRIVATE_MODEL.zip` on the review machine (the bundle is intentionally
outside GitHub and was not found on this machine). The tracked repository
size was audited at about 1.9 MB across 159 tracked files (no datasets,
artifacts, virtual environments or credentials); submission-ZIP preparation
follows the same private-bundle exclusion rules.

## Automatic assessment DTI — November 15, 2026

The assessment also displays the actual backend nominal annual APR as a read-only interest-rate field. It clears if metadata is unavailable; no custom-rate input or financial/API rule changed.

Owner-requested live DTI preview now updates from monthly debt divided by annual income/12. Default mode shows a read-only value; missing/invalid inputs clear it. Explicit manual entry remains available. The browser submits monthly debt with null DTI, preserving authoritative backend derivation and genuine inference. JavaScript controller regression covers edits, zero debt, invalid income, draft synchronization, submission and manual-mode recovery. No production model or backend changes.


## HOD navigation and native setup verification — November 14, 2026

The owner explicitly authorized finishing the work, reviewing it again, then
committing and pushing the reviewed source to `Vaddi-Srisanth/Revive` on
`codex/academic-cleanup`. This supersedes earlier stop-before-commit/push gates
for this source-only change. Model publication, datasets, credentials, approvals,
generated review files, hosting, default-branch changes and merges remain outside
the authorized push.

All **21 source folders** now contain `00_FOLDER_GUIDE.txt`, with immediate file
purposes, real function names where useful and Finder/File Explorer instructions.
Comments explain important Python, JavaScript, HTML and CSS steps without changing
their business calculations. Private/generated folders are excluded from the
guide inventory; the root guide explains their roles without listing contents.

The new `local_execution/setup_local.py` creates a native `.venv-revive`, installs exact
applicable pins from official PyPI and verifies/imports only the three approved
owner-supplied ZIP files. It never deserializes a model or overwrites different
existing private files. `--check` verifies the installation offline. The launcher
automatically chooses that environment, so shell activation is unnecessary.

Actual clean installation exposed and fixed two portability problems: macOS
needs the official `xgboost==3.2.0` distribution instead of unavailable macOS
`xgboost-cpu` wheels, and portable POSIX Python environments need interpreter
symlinks while Windows uses native copies. Every other frozen version/hash guard
remains strict. The loader permits only the documented same-version macOS
distribution-name alias. XGBoost's native library is imported lazily only for its
optional historical training branch; the frozen Logistic app does not require
OpenMP/Homebrew. Full historical research tests still need the relevant native
library. No production coefficients, preprocessing, calibration, financial rule
or saved artifact was changed.

Final local checks in the newly installed native environment: **493 Python tests
passed**, with 44 existing Joblib/NumPy deprecation warnings; **223 JavaScript
tests passed**; Ruff and pip check passed. A source-only copy in a path containing
spaces successfully installed from official wheels, imported the private bundle
into initially absent data/artifact folders, passed offline checks and started
through the automatic native environment selection. Genuine frozen probability
remained **0.1553717735807111**; standard-port readiness, WITHHELD/evidence and
finance-only alternatives also passed. A real native-venv regression and binary
newline-byte import coverage were added after the independent final review.

All 33 applicable Windows CPython 3.13 x64 dependency wheels were downloaded
successfully. That verifies wheel availability, not native Windows execution.
The source workflow now runs the suites on macOS, Windows and Linux after this
branch is pushed; native remote results must be inspected and reported separately.
Browser visual/print coverage remains the previously recorded NOT RUN boundary.
The small private model handoff stays outside the repository and is not uploaded
with source. Final staged scope, hashes and push outcome are reported after the
source gate completes; do not infer public deployment or universal zero-error
support from these checks.

## Final academic cleanup verification — November 14, 2026

The owner-authorized refactor is implemented locally on `codex/academic-cleanup`
from S8 commit `68979427f12d96189f8e894b8e326def08057633`; no new commit or
staging has occurred. The 47 pre-cleanup uncommitted S9 source/documentation
files and their patch were backed up and hash-verified outside the repository
before changes. Private datasets, model bytes and credentials were not copied
into that backup or removed from their existing locations.

Versionable project files decreased from **143 to 134**: **16 removals, 22
renames/archive moves and seven additions** relative to that saved working tree.
The isolated CSV research workflow and previous private aggregate results remain
preserved. No new real-data training/evaluation was run during cleanup.

Verification: **433 Python tests passed** (44 existing Joblib/NumPy warnings),
**223 JavaScript tests passed**, Ruff and dependency checks passed, and all **18
application/science/script modules** loaded successfully without running their
CLI training entry points. All **12 protected artifact/audit/register hashes**
are unchanged. Original ML Python source, dependency pins and API schemas remain
byte-identical; moved business functions and API handlers retain their verified
S8 behavior. All **209 local Markdown links**, 34 Python syntax files and 36
JavaScript syntax files passed; private-file, secret-pattern and Git whitespace
checks passed. The retired switch, container and proxy tests were removed with
those implementations; current feature/security tests and new startup/import
regressions remain.

Actual `python local_execution/run_app.py` startup serves frontend and API on
`http://127.0.0.1:8000`. Ten exported Postman-compatible fictional requests passed
over HTTP, including schema/debt validation, WITHHELD risk, genuine sensitivity,
evidence and finance-only alternatives. Six direct page routes returned 200,
twelve private/debug/old-mode paths returned 404, and twenty concurrent asset
requests succeeded. Actual renamed browser Fetch modules also reached the real
local API, with no runtime-configuration request or prediction fallback.

The original fictional assessment returned probability **0.1553717735807111**,
EMI **498.2146471927679 USD/month**, and burden **29.96429294385536%**. Its fixed-debt
54,000 USD/year sensitivity returned **0.16347567248621706**, a difference of
**0.8103898905505946 percentage points**; no causal or approval claim follows.

Live browser navigation, refresh and print-preview checks are **NOT RUN** for
this refactor because permission to open the local browser origin was declined.
Automated controller/markup/report tests and direct HTTP loads do not establish
visual or print-preview parity. Prior S8 browser evidence remains historical.
No new screenshots were generated. This coverage gap remains for owner review.

Obsolete review containers and the temporary HTTPS research-mode test services
were stopped; no Docker volume, image, private artifact or dataset was deleted.
No push, merge, deployment, publication, visibility change, paid action or history
rewrite occurred. Stop here for owner review before committing.

**Document ID:** REVIVE-STATUS-001 | **Version:** 1.0 | **Last update:** 2026-11-14\
**Phase:** S0–S8 accepted through local S8 commit `68979427f12d96189f8e894b8e326def08057633`. Isolated S9 exploratory research and measured results are preserved. Owner-approved academic cleanup is in progress on `codex/academic-cleanup`; no cleanup commit or public deployment is claimed.
**Active slice:** **Academic cleanup — manual folder guides/comments, simple private-model setup, local verification and owner-authorized reviewed source commit/push on `codex/academic-cleanup`; no merge, release, visibility change or deployment**.
**Evidence:** S3 implementation baseline `23c6eb85119c3084ee76028baa8745371d09c88c`; see S2 and later closeouts below. Earlier work logs are historical. S7 source is synchronized with the owner-selected private Revive repository; source publication did not deploy an application or publish the model. No live HTTPS URL or Kaggle publication is claimed.

## 1. Archived planning dashboard — 2026-11-11

This original snapshot predates S1–S3. Its NOT STARTED and OPEN entries must be read with the later evidence and current header; it is retained for traceability.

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

## 2. Initial project facts and recorded decisions (historical baseline)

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

## 3. Initial verification from user reports (historical baseline)

1. The uploaded full-profile scan reports 2,260,701 accepted and 27,648,741 rejected records; rejected records have no observed subsequent repayment label.
2. Standard resolved: 1,076,751 fully paid and 268,559 charged off, across all years and tenors, for **1,345,310** standard resolved records.
3. 36-month 2011–2014 resolved: **278,468 fully paid + 42,095 charged off = 320,563**, historical selected-cohort charged-off share approximately 13.13%.
4. In the selected 11-feature audit, **16,925** employment-length nulls and **181** revolving-utilisation nulls; the checked selected-cohort rules reported **zero** nonpositive incomes, negative DTIs or FICO values outside 300–850.
5. **Not verified:** full numeric distributions, all valid category mappings, duplicates, raw observation cutoff, true final default horizon, protection against selective labels, calibrated risk quality, deployment or ranking performance.

These initial items are **research context**, not implementation evidence. Later sections record the completed S1/S2 work and S3 baseline. See `ML_RESEARCH.md` for measured results, methodology and continuing limitations.

## 4. Archived S0 checklist

1. [ ] Assign four team owners and integration lead; use the approved Python 3.13.3 runtime.
2. [ ] Create GitHub repo structure and copy nine planning docs to `docs/`.
3. [ ] Implement `backend/app/schemas.py` according to TRD.
4. [ ] Implement deterministic `backend/app/loan_affordability.py` and validate expected $15,000/36-month/12% EMI.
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
| R-07 | Rule-based evidence priority does not establish empirical acquisition benefit | High | Test exact S6 output-dependency rules and disclose their method; masked-data research deferred / NOT RUN, no value-of-information superiority claim |
| R-08 | OOD or unsupported hypothetical scenarios | High | Manifest support boundaries and warning/withheld policy, measured tests |
| R-09 | Real-person financial privacy if deployed publicly | High | Fictional demos only, no PII fields or server retention, minimal logs |
| R-10 | Team unfamiliar with XGBoost/calibration | Medium | Logistic baseline first, learning while implementing, deploy measured winner |
| R-11 | November 21, 2026 submission deadline; publication/hosting gates outstanding | Medium | Keep local S4 independent; obtain separate owner approval near the deadline for publication and deployment |

## 6. Decisions requiring actual team confirmation

- Who is the integration/merge owner, and who owns ML/backend/frontend?
- Python 3.13.3 is approved. The team still needs to confirm the long-term dependency-lock tool.
- The earlier working-window question (36 hours versus 10 days) is superseded by the confirmed November 21, 2026 submission deadline. Milestone dates are planning targets; publication and deployment still require separate approval.
- Has anyone confirmed the original Lending Club source licence and exact observation cutoff?
- The initial answer to whether real scores/metrics existed was **no**. The S2 closeout below now records the frozen model and single final evaluation; do not rerun that evaluation.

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

Complete the owner-approved academic cleanup/manual navigation/private setup on
`codex/academic-cleanup` from accepted S8
`68979427f12d96189f8e894b8e326def08057633`. Keep one local app entry point,
plain folder guides and explanatory comments. Preserve all genuine outputs,
contracts/privacy, frozen science, consumed holdout and isolated research results.
Verify native setup/private-bundle import, complete regression/integration and
Git/artifact hygiene, then commit and push only reviewed source to the existing
Revive origin on this branch as explicitly authorized. Never include private
model/data/approval bytes, change visibility/default branch, merge, create a
release, deploy, incur host charges or publish to Kaggle. Earlier stop-before-
commit/push work logs are historical and superseded only for this source action.

## 10. S1 implementation evidence (historical work log)

The following gate statements record the S1-era state; later S2 closeout evidence supersedes the then-closed training gate.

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
no broken requirements. Two `python -m machine_learning.build_dataset` runs with the
same archive and member published 320,563 rows each under ignored
`data/s1-splits` and `data/s1-repro`. SHA-256 matched for all three CSVs and
their audit report. Hosted CI was not run.

Pre-commit review fixes: the complete suite passed 87 tests, including four
Windows junction cases run with permission to create test junctions. Ruff,
`pip check`, `git diff --check` and output ignore checks passed. The real
archive audit and build were rerun into ignored `data/s1-review-audit.json`
and `data/s1-review-splits`. The cohort reconciled to 320,563 rows and SHA-256
matched the prior standalone audit, all split CSVs and the build audit report.

## 11. S2 synthetic implementation (historical work log)

This section preserves the earlier synthetic-only stage. See the subsequent S2 closeout for the later owner-authorized local training/evaluation decision.

S1 commit 4f7b06d is the S2 branch baseline. The active root specification
authorizes synthetic experiments and dependency checks. Real-data fitting
and evaluation remain blocked by unresolved source permission and require
explicit owner approval. See [S2 protocol](machine_learning/S2_PROTOCOL.md).

The S2 pre-commit changes add separate local training and final-evaluation
grants, a local evaluation register, and CLI output restrictions. The real
source-use gate remains closed. See machine_learning/S2_PROTOCOL.md for the grant fields,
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
locally. See ML_RESEARCH.md and machine_learning/model_card.md for results and limitations.
S3 completed locally. See the faculty roadmap update below.

## Faculty submission roadmap

Deadline: November 21, 2026. The submission requires a verifiable Kaggle Models URL and version. The live prediction API URL is separate. See docs/s3.5-academic.md.

S3 completed locally at `23c6eb85119c3084ee76028baa8745371d09c88c`. S3.5A covers documentation and local private-package preparation; its closeout does not require publication. This work does not upload or publish the package, and Kaggle account-side visibility has not been verified. Public visibility and Apache-2.0 licensing remain pending owner decisions. Kaggle publication is deferred until closer to November 21, 2026, with separate owner approval; hosting also requires separate approval. S4 can proceed independently with the unchanged locally hosted FastAPI backend after S3.5A closeout and owner review of its implementation plan. S4 and S5–S7 remain planned.


## S3.5A verification — 2026-11-13

This documentation commit records the reviewed S3.5A recovery and private-package
preparation checks. S4 remains planning only. The archived planning dashboard
above preserves its original labels; the current three-page HTML/CSS/vanilla
JavaScript plan is in `docs/s4-design.md`.

Verification used an isolated native arm64 Python 3.13.3 environment. All 31
applicable pinned requirements matched; `xgboost-cpu` 3.2.0 was built from source
for this environment. Existing tests passed: **137 passed**, with 44
Joblib/NumPy deprecation warnings, in 7.41 seconds. The command used
`PYTHONDONTWRITEBYTECODE=1 PYTEST_DISABLE_PLUGIN_AUTOLOAD=1 python -m pytest
backend/tests ml -q -p no:cacheprovider` with a fresh temporary `--basetemp`
directory. `python -m ruff check --no-cache backend ml` passed and
`python -m pip check` reported no broken requirements.

Final documentation consistency and local-link checks passed (46 paths, no
broken links), as did Git whitespace, ignore and sensitive-file hygiene checks.
The reviewed scope is 15 Markdown files only. All tracked backend, ML, sample,
CI and dependency files are byte-identical to the S3 implementation baseline.
The 33 original line-ending-only modifications were restored without content
changes. TRD encoding recovery used a verified reversible UTF-8/CP1252
transformation, retaining its intended S3.5 edits and original technical contracts.

Frozen model, manifest, final/selection metrics, validation indices and support
audit hashes match their recorded pins. The staging package contains exactly
the six approved files; model/manifest bytes match the frozen originals and the
requirements digest matches the academic handoff. The native ML runtime matches
the frozen manifest specification. A trusted hash-verified model startup and
fictional TestClient smoke passed for health, metadata, genuine assessment/direct
prediction parity, missing-FICO WITHHELD and invalid-input 422 cases. No 2014
holdout was reopened. Checked frozen/staging/audit files were unchanged afterward.
No real-data training, recalibration, S3 behavior change, push, merge, upload,
publication or deployment was performed. Account-side Kaggle visibility remains
unverified and all publication/licensing decisions remain separate approval gates.


## S4 local implementation — 2026-11-13 (awaiting owner review)

The owner accepted S3.5A and authorized S4 implementation without an automatic
commit. This entry supersedes the earlier handoff's S4-planned wording; earlier
checkpoints remain historical. No S4 commit, push, merge or deployment occurred.

Implemented Overview, Loan Assessment and Results as separate HTML pages with
shared warm editorial CSS tokens, self-hosted Instrument fonts, accessible form
controls, responsive navigation and reduced-motion support. Ten small vanilla
JavaScript modules handle metadata, typed requests, volatile state and safe DOM
rendering. The stdlib loopback helper serves only frontend assets and proxies the
three existing S3 business routes. It does not modify the FastAPI application.
See frontend/README.md for the two-terminal setup and test commands.

The form supports all 11 frozen model fields, 36 months and existing-debt/DTI
source selection. Unknown stays null and known zero stays zero. Real Fetch
responses drive historical risk, separate illustrative eligibility, affordability,
evidence warnings and provenance. Invalid typed values show an error summary
and field feedback. Edits cancel/invalidate pending requests and previous results.
Native fallback uses POST with the submit button disabled until its JavaScript
handler is installed, preventing financial fields from entering GET URLs.

Manually entered fictional profiles/results stay in volatile worker memory.
The worker requests extended lifetime and active-port ownership; copied-token
concurrent tabs fork before reading. Normal page exit releases ownership while
retaining volatile state for navigation. Only the exact approved fictional demo
and its genuine response can use expiring tab-session storage. Edits/reset/model
changes clear it. Older or storage-denied browsers render manual results inline;
worker loss produces an honest empty Results page. No manual profile is persisted.

Verification on native macOS arm64 Python 3.13.3 and Node 26:

- `PYTHONDONTWRITEBYTECODE=1 PYTEST_DISABLE_PLUGIN_AUTOLOAD=1 python -m pytest
  backend/tests machine_learning tests/frontend -q -p no:cacheprovider` with a temporary
  `--basetemp`: **185 passed**, 44 existing Joblib/NumPy deprecation warnings,
  6.85 seconds (137 existing tests and 48 new proxy/markup tests).
- `node --test tests/frontend/core.test.mjs tests/frontend/view.test.mjs`:
  **28 passed**, including null/zero, validation, Fetch/timeout/422/503,
  WITHHELD, stale requests, demo expiry, worker loss, copied-token isolation,
  full navigation and rendered-result semantics.
- `python -m ruff check --no-cache backend machine_learning local_execution tests/frontend` and
  `python -m pip check`: PASS. No dependency or Python-version pins changed.
- Browser checks at 1280x720 and 390x844: all three pages/navigation, no horizontal
  overflow, keyboard menu Enter/Escape, field labels, validation focus, direct-load
  empty state, stale-edit invalidation, unavailable backend and genuine missing-FICO
  WITHHELD passed. Browser logs contained no app script warnings/errors.
- The approved fictional case rendered genuine historical risk **15.5%**, EMI
  **$498.21** and combined burden **30.0%**. An independent local-proxy request
  matched direct inference from the trusted hash-verified frozen artifact.
  These are fictional runtime smoke results, not a new scientific evaluation.
- Frozen model/manifest/evaluation/staging/support-audit hashes match prior pins.
  No holdout was reopened, no real-data training/recalibration occurred and all
  tracked backend, ML, sample, CI and dependency files remain unchanged.

Review boundaries: no formal screen-reader audit or exhaustive browser/device
certification is claimed. Manual cross-page recovery depends on browser worker
lifetime; unsupported engines use the documented inline/empty fallback. The
visual identity follows docs/s4-design.md; inline fallback is an explicitly
documented extension to its loss/empty-state plan. S5–S7 remain unimplemented.
Kaggle publication, public visibility, licensing and public hosting remain
separate later owner-approval decisions. Await review before committing S4.


## S4 product-quality review — 2026-11-13 (awaiting owner review)

The owner requested a targeted quality pass without committing. Existing S4
work was backed up outside tracked files. No S4 commit, staging, push, merge,
publication, deployment or S5–S7 work occurred.

Confirmed and corrected: the demo navigation fragment replayed on refresh;
late restore/readiness/request completions could supersede newer input or work;
page exit cleanup could register too late; body-read cancellation could be
misreported as a malformed response. A model-version/availability change now
clears an already displayed inline result and cancels its pending assessment.
Loading uses an explicit Assessing label, and fallback results receive focus.

Results now use structured, labelled inline sections when cross-page transfer
is unavailable. A saved verified response shown during a backend outage has a
compact timestamped warning, without a contradictory fatal-error panel. Empty,
loading and error states hide the Edit action. Input summaries describe
backend-derived DTI/debt without calculating extra prediction outputs. Result
assumptions and explanatory text have improved readability; withholding reasons
are shown only when relevant. The approved palette and fonts are unchanged.

An intermittent initial disabled form was observed during browser navigation.
Independent concurrent asset requests reproduced connection resets at the local
frontend server's default listen queue of five. The frontend-only helper now
admits a burst of connections with a queue of 64. A deterministic synthetic
20-client module test failed under the old queue (15 dropped/reset connections)
and passes under the new queue. A fresh 20-way static probe also passed 20/20.
The loopback preview was restarted; repeated full journeys then passed. No
speculative workspace/lifecycle redesign was introduced.

Final verification on native macOS arm64 Python 3.13.3 and Node 26:

- Full Python suite: **186 passed**, 44 existing Joblib/NumPy warnings, 7.16s.
  Loopback tests ran with the required local-network permission.
- `node --test tests/frontend/*.test.mjs`: **50 passed**, including controller
  races, cancellation during body reads, current readiness, structured fallback,
  safe text rendering and correct empty/saved/withheld semantics.
- Ruff, pip check, tracked and untracked whitespace, local links/assets, JavaScript
  syntax, Git ignore and sensitive-file hygiene checks: PASS.
- Desktop 1280x720/800 and mobile 390x844 renderings of all three pages were
  inspected. No horizontal overflow; keyboard menu Enter/Escape, field errors,
  focus outlines, live announcements and reduced-motion CSS were checked. Key
  normal-text contrast pairs meet 4.5:1; the field-border pair exceeds 3:1.
- Genuine fictional API result: **15.5%** historical charge-off probability,
  **USD 498.21/month** illustrative EMI and **30.0%** combined burden. A manually
  entered fictional case returned **8.5%**, **USD 398.57/month**, **21.6%**.
  Missing FICO returned WITHHELD without a fabricated probability.
- Browser journeys covered direct empty Results, edits invalidating results,
  pending-request supersession, refresh/back/forward, slow metadata, unavailable
  cross-page transfer, the 12-second request timeout, backend outage and retry.
  Review screenshots and diagnostic evidence are outside the repository.
- All 31 protected tracked backend/ML/sample/CI/dependency files remain byte-exact
  to HEAD; all 12 frozen/staging/audit hashes match prior pins. No holdout access,
  retraining, recalibration, model modification or S3 inference change occurred.

Manual data remains volatile; only the exact labelled fictional fixture may use
expiring session storage. Formal screen-reader certification and exhaustive
cross-browser coverage remain outside this review. S4 is ready for owner review
of the uncommitted changes; await explicit approval before committing.


## S4 approved local commit gate — 2026-11-13

The owner accepted the S4 implementation and functional verification, subject to
final checks, and authorized the local commit
`feat: build REVIVE multi-page JavaScript frontend`. Earlier pending-review
entries remain historical. S5 is not activated.

The complete reviewed scope is 32 files: five modified documentation files and
27 new source/test/font files. The 16-file product-quality delta described edits
to that existing implementation, not the whole commit. All 32 paths and hashes
matched the accepted review snapshots before these closeout-status updates.
The 27 new files are three HTML pages, two CSS files, ten JavaScript modules,
six font/license/provenance assets, one loopback helper and five test files.
No generated review artifact is part of this scope. Screenshots, backups,
verification reports and logs remain outside the repository.

Fresh native macOS arm64 Python 3.13.3 verification: **186 Python tests passed**
(44 existing Joblib/NumPy warnings, 7.26s), **50 JavaScript tests passed**, Ruff
and pip check passed. All 31 protected tracked files and 12 frozen/staging/audit
hashes match their prior pins. No model, methodology, dependency pin or S3
inference behavior changed, and no holdout was reopened.

A fresh browser Overview → Assessment → Results journey used the actual local
FastAPI service and displayed the fictional case at 15.5% historical risk,
USD 498.21/month illustrative EMI and 30.0% combined burden. Computed styles
match all five approved brand colors. Manual applicant details remain volatile;
only the exact labeled fictional fixture may use expiring tab-session storage.

Final index validation must confirm the exact reviewed file list, staged
whitespace and exclusion of private artifacts/data/secrets/screenshots before
creating the approved local commit. Stop afterward for owner review; no push,
merge, public deployment, Kaggle publication or later-slice work is authorized.


## S5 local implementation and verification — 2026-11-13 (awaiting owner review)

The owner accepted S4 commit `95d93dc27c7b6e488b242710f8f66db595bc35fd` and
authorized S5 implementation without a commit. Created
`feature/s5-decision-stability` from that clean baseline, preserved all existing
branches/history and archived the completed S4 specification in
`docs/slice-spec-s4.md`. The root slice specification now authorizes S5 only.

Implemented `frontend/stability.html` using the approved S4 palette, Instrument
fonts, shared layout/navigation and native accessible controls. Results links
to the lab; all four current pages share functional navigation. The lab reads an
immutable original workflow assessment and submits one hypothetical request
through the unchanged `/api/v1/assess`. No new backend route, framework or
dependency was needed. Scenario controls/results remain page-local and never
replace or serialize the original assessment.

Financial rules are explicit: default income changes hold the baseline API's
existing monthly debt fixed and submit null DTI for backend derivation. Explicit
DTI mode submits null debt so FastAPI derives replacement obligations from the
new income/ratio, never adds them to the original debt. No-change and loan-only
scenarios preserve the original DTI/debt pair exactly, including S3's accepted
0.5-percentage-point consistency tolerance. The remaining eight model inputs
and term stay unchanged. EMI, burden, policy and risk remain actual API outputs.
Display-only input accounting and USD/percentage-point differences use unrounded
values before presentation rounding; missing/withheld comparisons remain null.

The comparison has a semantic table and zero-based visual bars, changed/constant
features, accounting provenance, separate evidence/policy/support records and
historical/noncausal limitations. Unsupported or withheld hypothetical outputs
have a caution before the numeric table. Original missing evidence is actionable
before any comparison. No risk bands, fabricated explanations, confidence
intervals, causal claims or guaranteed approval are introduced.

Edits/reset/newer requests/navigation cancel and invalidate stale work. Original
expiry/replacement and model/policy mismatch cannot produce a current comparison.
Recovered fictional-session baselines respect their original absolute expiry,
including while inference is pending. Global clear removes original/scenario
DOM values as well as local references. Timeout errors focus a clear retry
message rather than an empty field-error summary. Refresh resets hypothetical
controls to the baseline; unsupported manual handoff shows an honest empty state.

### Actual fictional runtime results

The original case is the unchanged fictional Applicant A: loan USD15,000, annual
income USD60,000, qualifying existing debt USD1,000/month, model DTI20, FICO680,
36 months; all remaining model attributes match the existing sample. All
scenarios retain that evidence. APR remains 12% nominal annual reducing balance, fees
excluded; the 40% burden guideline remains illustrative.

| Case | Income USD/year | Loan USD | Effective DTI % | Existing debt USD/month | Historical risk % | Risk change pp | EMI USD/month | Burden % | Policy |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| Original / zero change | 60,000 | 15,000 | 20.00 | 1,000 | 15.54 | 0.00 | 498.21 | 29.96 | PASS |
| Loan only | 60,000 | 12,000 | 20.00 | 1,000 | 14.74 | -0.80 | 398.57 | 27.97 | PASS |
| Income, fixed debt | 54,000 | 15,000 | 22.22 | 1,000 | 16.35 | +0.81 | 498.21 | 33.29 | PASS |
| Explicit DTI30 | 54,000 | 15,000 | 30.00 | 1,350 | 16.93 | +1.39 | 498.21 | 41.07 | REVIEW |
| Loan + income | 54,000 | 12,000 | 22.22 | 1,000 | 15.51 | -0.02 | 398.57 | 31.08 | PASS |
| Income36,000, fixed debt | 36,000 | 15,000 | 33.33 | 1,000 | 19.35 | +3.82 | 498.21 | 49.94 | REVIEW |

For the income54,000 case, risk delta is exactly 0.8103898905505946pp, EMI delta
USD0 and burden delta 3.3293658826505954pp. For loan12,000, EMI delta is
USD-99.64292943855361/month. These are runtime examples, not new evaluation
metrics, causal effects or evidence of improved real-world creditworthiness.

Two genuine baselines and seven requests generated by the actual JavaScript
helper were checked. All seven scored API probabilities matched trusted direct
pipeline inference exactly on backend-prepared inputs; two missing-FICO profiles
remained WITHHELD and were not directly scored. Baseline p was
0.1553717735807111; income54,000 p was 0.16347567248621706; explicit DTI30 p was
0.16927448351834726. The recorded requests, responses, deltas, parity checks,
review screenshots and diagnostic logs remain outside the repository.

### Verification and review boundary

- Native macOS arm64 Python3.13.3, unchanged pinned specifications; Node26.11.1.
- Complete Python suite: **188 passed**, 44 existing Joblib/NumPy warnings,
  7.54s. Complete JavaScript suite: **98 passed** (50 existing S4 regressions
  plus 48 S5 model/controller/renderer regressions).
- Ruff, pip check, JavaScript syntax, whitespace, local links/assets, ignore and
  sensitive-file checks passed. No new dependency or runtime pin.
- Actual browser checks passed: complete Overview/Assessment/Results/Lab flow,
  fictional and manual baselines, zero/income/loan/explicit-DTI scenarios, actual
  policy transition, reset, refresh, baseline preservation, missing FICO, numeric
  support warning, keyboard menu/error focus, latest-request ownership, backend
  outage/retry, 12-second timeout and worker-denied privacy fallback. Desktop
  1280px and mobile390px layouts had no horizontal overflow.
- All 31 protected backend/ML/sample/CI/dependency files and 12 frozen/staging/
  audit hashes are unchanged. Original ML protocol text and the S2 measured
  addendum remain intact; the inserted S5 clarification defers the proposed
  held-out stability experiment as NOT RUN. No holdout was opened, model trained,
  recalibrated or modified; S3 inference behavior is unchanged.

Remaining limitations: manual cross-page recovery depends on volatile worker
lifetime; unsupported engines use the documented empty state and can use only
the exact labeled fictional fallback. Scenarios are intentionally not restored
after refresh. No formal screen-reader certification, exhaustive browser matrix
or public hosting verification is claimed. Only fictional/synthetic cases were
used; no portfolio stability benchmark or new scientific performance claim.

S5 is implemented and verified locally, pending owner review before any staging
or commit. S6/S7, public deployment, Kaggle publication, push and merge remain
out of scope. Stop here for review.

## S5 accepted local closeout and bounded audit — 2026-11-14

The owner accepted the reviewed Decision Stability Lab and authorized its local
commit `ca32624155d825d8604e2107029bf6da5f212b1f`,
`feat: implement REVIVE S5 Decision Stability Lab`. The exact commit contains
24 reviewed files: eight new and 16 modified. Its parent is the approved S4
baseline. The working tree was clean after the commit. Earlier S5 pending-review
language above is historical and superseded by this acceptance.

All 49 reviewed source/asset/test hashes matched accepted verification, so tests
were not rerun solely for the commit. Accepted results were 188 Python tests and
98 JavaScript tests passed, with Ruff and pip check passing. All 31 protected
source files and 12 frozen/staging/audit hashes were unchanged; no private or
generated review files were committed. Nothing was pushed or deployed.

The subsequent single bounded browser audit confirmed no BLOCKER or IMPORTANT
defect and made no source edits. Chromium desktop 1280px and mobile 390px checks
covered real comparisons, reset, refresh, direct empty, missing-FICO WITHHELD,
controlled failure and stale-response recovery. The approved colors/Instrument
fonts, sampled text contrast, zero-based charts, signed USD/pp values and
historical/noncausal/illustrative disclosures were retained. Only cosmetic
doubled punctuation in a provenance sentence was noted and left unchanged.

Safari 27.2 completed a genuine fictional assessment and opened the correct
Stability baseline. Safari scenario/reset/refresh/mobile coverage remains
**NOT RUN** because user activity interrupted browser control. No Safari defect
or exhaustive browser/accessibility certification is claimed. New screenshots,
environment recovery logs and audit evidence remain outside the repository.
The owner accepted S5 and authorized S6; no S7 work is activated.

## S6 local implementation and functional verification — 2026-11-14 (awaiting owner review)

Created `feature/s6-evidence-priority` from the clean approved S5 baseline and
preserved the completed S5 specification in `docs/slice-spec-s5.md`. The current
owner request supersedes earlier empirical sensitivity-ranking implementation
plans for this slice. S6 implements a transparent deterministic decision-impact
policy, while the original ML_RESEARCH acquisition experiment is preserved and
marked **deferred / NOT RUN**. No holdout access, retraining, reference fitting,
candidate-value guesses, feature-importance scores or new scientific metric
is authorized.

Implementation approach: an additive bounded evidence route reuses strict
assessment validation, preparation, support and affordability definitions;
`explore.html` presents actual backend findings with priorities, reasons,
affected outputs, provenance and correction actions. `READY` evidence is not a
new prediction; draft review remains explicitly unscored. The existing volatile
manual and exact-fictional privacy/lifecycle boundaries are preserved. S7
alternatives/reporting, public hosting, Kaggle publication, push, merge and an
S6 commit remain excluded. The actual functional checks and fictional examples
below are implementation evidence, not a new ML evaluation or approval decision.

### Architecture and implemented safeguards

The additive `POST /api/v1/evidence/priority` uses new strict
EvidenceReview request/response schemas and the existing S3 preparation,
support and affordability functions. The original assessment contract and
inference behavior remain unchanged. A bounded request contains one application,
current model/policy versions and opaque correlation references. The route runs
no model prediction and returns at most 24 findings; malformed, invalid or
contradictory data remains a typed error, never a fabricated successful review.
Body/type limits and explicit 409 context mismatch / 503 unavailable paths apply.

Method `decision-impact-policy-v1` / policy `evidence-impact-v1` sorts blocking
before review before informational findings. Within a tier, unavailable EMI/
combined-burden dependencies come first, then canonical feature order and issue
code; the combined-burden policy record follows feature findings. Each card
shows the reason, affected output/effect, source and next action. The nine-input
presence count does not claim accuracy, authenticity, model support or approval.
Missing evidence is not high risk. Known zeroes, supported Unknown employment
and fitted missing-utilisation caveats retain their existing meanings.

`explore.html` is the fifth real page and uses the approved S4 palette,
Instrument fonts, shared navigation and accessible control patterns. It reviews
the original assessment or a valid typed volatile draft without replacing it.
Rankings stay page-local. Direct-load/worker-loss/expiry has an honest empty
state; refresh recomputes recoverable current input only. Reset, changed source,
newer work, context change and navigation invalidate old requests. Invalid drafts
show correction guidance and an Input corrections needed header without sending
a fake evidence request. Returned text is inert; failures receive focus and
clear retry guidance. No S7 alternative/report controls or new durable manual
storage are introduced.

### Genuine fictional evidence examples

Seven actual runtime cases were exercised through FastAPI, with repeat requests
producing the same priorities and evidence states. They were also checked for
consistency with the unchanged S3 assessment rules. No hidden feature values or
model outcomes were invented.

| Fictional case | Required inputs present | Evidence state | Actual ranked findings |
|---|---:|---|---|
| Complete Applicant A | 9/9 | SUFFICIENT | No items; no invented gaps |
| Missing FICO only | 8/9 | NEEDS_EVIDENCE | 1 FICO lower bound — BLOCKING |
| Missing annual income, DTI/debt source, FICO and optional utilisation | 6/9 | NEEDS_EVIDENCE | 1 annual income, 2 existing DTI/debt source, 3 FICO — BLOCKING; 4 utilisation — INFORMATIONAL |
| Unfamiliar home-ownership category | 9/9 | NEEDS_EVIDENCE | 1 home ownership — BLOCKING support finding |
| Loan amount USD 100,000 | 9/9 | NEEDS_REVIEW | 1 amount outside observed support; 2 combined-burden policy finding — REVIEW |
| Known income USD 36,000 with USD 1,000/month existing debt | 9/9 | NEEDS_REVIEW | 1 combined-burden policy finding — REVIEW, not missing evidence |
| Known zero debt and DTI | 9/9 | SUFFICIENT | No gap invented from valid zeroes |

For missing FICO, historical risk is WITHHELD and illustrative eligibility needs
review while EMI and combined burden remain available. The correction links
to the FICO control, and the UI does not infer a probability or high-risk label.
For the partial financial/bureau case, income and the existing-obligation source
come first because they also block combined burden. FICO blocks risk/evidence
review without blocking finance; optional utilisation is a preprocessing caveat.
The EMI is available from the supplied amount, combined burden is unavailable,
and draft review remains explicitly unscored. Missing DTI/debt is one finding
linked to the existing debt-source selector, not a guessed second obligation.

For numeric out-of-support and known burden review, the evidence may be READY
for model scoring while policy/support still need review. `prediction_not_run`
remains true: no probability originates from the evidence route. Actual request,
response, repeatability and browser records remain outside the repository.

### Executed verification

- Native macOS arm64 Python 3.13.3, unchanged pinned requirements: complete
  Python suite **241 passed**, 44 existing Joblib/NumPy warnings, 5.43s.
- Complete JavaScript suite after the final client-coherence and invalid-draft
  header regression changes: **152 passed**. S4 assessment and S5 Stability
  regressions remain included. Ruff and pip check: PASS; no dependency changes.
- Real Chromium browser at 1280x800 and 390x844: direct empty, complete evidence,
  missing-FICO assessed input, partial valid draft, correction focus, keyboard
  menu Enter/Escape, refresh, global clear and no horizontal overflow: PASS.
- Controlled 503, malformed JSON and 12-second timeout left no fabricated
  findings, showed focused recovery and retried successfully. A five-second
  delayed older refresh could not replace the newer checked result: PASS.
  Browser console contained no app messages/errors.
- Genuine S4 assessment regression: historical charge-off probability
  15.53717735807111%, EMI USD 498.2146471927679/month and combined burden
  29.96429294385536%. Genuine S5 fixed-debt income USD 54,000 scenario: risk
  16.347567248621706%, unchanged EMI and burden approximately 33.29366%
  (display 33.29%).
  These are fictional runtime regressions, not new evaluation metrics.
- Negative income stayed an input-correction state with no fake evidence POST;
  a direct invalid new-route request returned 422 and a stale version returned 409.
  Complete/zero, missing/support/policy and repeatability runtime checks passed.

Screenshots and generated review files remain outside tracked project files in
the local `s6-review-20261114` review directory. Captures include
`complete-desktop.jpg`, `missing-fico-desktop.jpg`, `priorities-desktop.jpg`,
`priorities-mobile.jpg`, `invalid-draft-desktop.jpg`, `unavailable-desktop.jpg`
and `timeout-desktop.jpg`. Safari and Firefox are **NOT RUN for S6**; earlier S5
Safari observations are not claimed as S6 coverage. No formal assistive-technology
certification or public hosting verification is claimed.

Remaining limitations: this is deterministic rule-based decision-impact
prioritization, not empirically benchmarked acquisition, feature importance,
formal value of information or causal benefit. Manual cross-page recovery still
depends on volatile worker/browser lifetime; unsupported/lost recovery uses the
documented empty state and exact-fictional fallback only. The 2014 holdout
remains sealed and the frozen model/scientific evidence remains protected.
Final repository checks passed: 23 Python files parsed, 25 JavaScript files
syntax-checked, 90 local Markdown links, 58 HTML references, three CSS font
references and all five-page navigation sets verified. Fourteen private-file
ignore probes, secret/private-path, text encoding, unintended-binary and Git
whitespace checks passed. No dataset, artifact, evaluation record, credential,
screenshot or generated review file is part of the uncommitted source scope.

All 12 frozen/staging/audit hashes match the pre-S6 pins. Of the 31 protected
S5 source-boundary files, 29 remain byte-identical. The approved additive
`main.py` change preserves all seven original S3 handler/helper ASTs; `schemas.py`
preserves all 21 existing class/helper ASTs and its original byte prefix. S5 JavaScript,
financial rules, model/inference, dependency specifications, original ML
research protocol and S2 measured-results addendum remain unchanged. No holdout
was opened, model fitted/recalibrated, private file published or ML methodology
changed.

Final local state: `feature/s6-evidence-priority`, HEAD
`ca32624155d825d8604e2107029bf6da5f212b1f`, 32 reviewed source/documentation/test
paths changed (22 modified, 10 new), all unstaged and the index empty. S6 is
implemented and verified locally, pending owner review before committing.
No commit, push, merge, public deployment, Kaggle publication or S7 work was
performed. Stop for owner review.

## S6 accepted local closeout — 2026-11-14

The owner accepted S6 Evidence Priority and authorized local commit
`92a8e9357a699bd4fe02385f9fe1ee92e6d9e646`,
`feat: implement REVIVE S6 Evidence Priority Engine`. It contains exactly
32 reviewed files, 22 modified and 10 new, from the approved S5 parent.
The working tree was clean after committing. Earlier S6 pending-review and
stop-before-commit statements above are historical and superseded by acceptance.

The reviewed implementation matched accepted verification: 241 Python tests and
152 JavaScript tests passed, with Ruff and pip check passing. Staged review
preserved the original research protocol, S2 measured results, S3 behavior and
all 12 protected artifact/staging/audit hashes. The complete staged documentation
was reviewed, and a single extra EOF blank line in the S5 archive was trimmed
before final whitespace validation. No implementation change required a test
rerun. Datasets, model binaries, evaluation registers, credentials, screenshots
and generated review artifacts were excluded. Nothing was pushed or deployed.

## S7 implemented and locally verified — 2026-11-14

Created `feature/s7-alternatives-report` from the clean approved S6 baseline and
archived the completed S6 specification in `docs/slice-spec-s6.md`. The current
owner request activates Responsible Loan Alternatives on Explore and a printable
Decision Report. Finance-only candidate comparison is chosen explicitly; no
alternative historical-risk probability is computed, fabricated, interpolated
or mislabelled as WITHHELD. Original risk and genuine available S5 observations
remain separate. The original ML_RESEARCH alternatives experiment is preserved
with a current implementation-boundary clarification; no scientific methodology,
metric, frozen model or holdout access is changed.

Implementation approach: reuse strict backend preparation/finance/policy/support
for a bounded additive amount-comparison route, require an explicit positive
minimum need and generate at most three supported smaller amounts. Preserve the
36-month, 12% nominal reducing-balance, excluded-fee and illustrative 40% rules.
Extend the existing Explore workspace and evidence view, and add a sixth page
that assembles only genuine current available original/evidence/sensitivity/
alternative sections with browser printing. A bounded volatile section handoff
may retain computed sections for the current original/model/policy context;
manual profiles and new sections never enter durable browser storage. Lost,
missing, stale or unsupported recovery remains explicit in the report.

### Executed automated verification

- Native macOS arm64 Python **3.13.3**, project pinned dependencies: full Python
  suite **306 passed** in 4.13 seconds, with 44 existing Joblib/NumPy warnings.
- Full JavaScript suite: **223 passed, zero failed**. Tests cover bounded server
  finance/selection parity, request/response/context validation, genuine-result
  section binding, privacy, missing/withheld/partial states, stale requests,
  reset and report rendering/print verification.
- `ruff check --no-cache` and `pip check`: **PASS**. No dependency pins changed.
- Product review reproduced one defect: print verification retained an old
  supplementary section when that section was cleared, replaced or expired
  while the original remained current. Verification now rebuilds and rerenders
  the current snapshot, schedules the earliest available section expiry and
  rejects an older pending verification after a newer refresh. Three focused
  controller regressions pass as part of the full JavaScript suite.

### Actual fictional frontend/API observations

Requests went through the loopback frontend proxy to the trusted local FastAPI
runtime, using model `revive-s2-v1-4003c53f5f39`, assessment policy
`demo-policy-v1` and alternatives policy `amount-comparison-v1`. These are
fictional runtime checks, not new model evaluation or new saved ML metrics.
The original USD 15,000 assessment used annual income USD 60,000, existing DTI
20 percentage points and existing debt USD 1,000/month. Its actual historical
charge-off probability was **15.53717735807111%**. Only the loan amount changed
for the following finance-only comparison, with explicit minimum need USD 10,000:

| Row | Amount USD | EMI USD/month | Combined burden | EMI change USD/month | Burden change pp | Total interest USD |
|---|---:|---:|---:|---:|---:|---:|
| Original | 15,000 | 498.214647 | 29.964293% | 0 | 0 | 2,935.727299 |
| 90% comparison | 13,500 | 448.393182 | 28.967864% | -49.821465 | -0.996429 | 2,642.154569 |
| 80% comparison | 12,000 | 398.571718 | 27.971434% | -99.642929 | -1.992859 | 2,348.581839 |
| Minimum-need comparison | 10,000 | 332.143098 | 26.642862% | -166.071549 | -3.321431 | 1,957.151533 |

All four rows returned illustrative PASS, which is not actual approval.
Alternative historical risk was **NOT COMPUTED**; no candidate inference was
run and no alternative probability is inferred from the lower payments.
Shared finance-helper parity and frontend request/original binding passed for
all six successful actual comparison responses. Additional actual cases:

- Missing FICO preserved original risk WITHHELD/null and returned finance-only
  comparisons without inventing risk. A real browser assessment showed S6 FICO
  BLOCKING rank 1 with 8/9 required evidence present, four real S7 financial
  rows and a report retaining WITHHELD plus genuine evidence. The prior S5
  section was correctly cleared/missing for this new original.
- Missing income or debt source returned INCOMPLETE with real EMI/cost values,
  null combined burden and illustrative REVIEW, rather than zero burden.
- Minimum equal to the requested amount returned NO_VALID_ALTERNATIVES with a
  reason; minimum above it returned HTTP 422.
- Unsupported original amount USD 100,000 retained its warning; unsupported
  90%/80% amounts were excluded and only the supported USD 10,000 comparison
  was returned. No creditworthiness claim follows from that support range.

### Browser and print observations

- Real Chromium at **1280x800** and **390x844**: original assessment → S5
  fixed-debt income USD 54,000 scenario → Explore evidence → explicit minimum
  USD 10,000 alternatives → Report succeeded. All three genuinely computed
  supplementary sections were AVAILABLE in the supported volatile workspace.
  The 390px layout had no horizontal overflow.
- Native **Safari 27.2**: actual assessment, S6 evidence and alternatives passed.
  This browser did not provide the required extended volatile-worker handoff;
  Report recovered only the permitted exact-fictional original and explicitly
  labelled supplementary sections missing. No manual or optional-section
  serialization was added to bypass this limitation.
- Safari's actual Print / Save as PDF action opened a **three-page US Letter,
  100%** native print preview. Navigation/actions were omitted; the educational
  disclaimer and research limitations remained visible. This verifies the
  actual browser print dialog, not a programmatically generated PDF.
- With the real backend stopped, an attempted comparison failed and cleared
  prior rows without fabricated fallback results. Offline Report explicitly
  identified genuinely retained prior results and their status. Retry and
  refresh passed after the backend was restarted.
- Clearing the workspace and refreshing Report left an empty report, no
  financial result text and printing disabled. Direct Explore navigation left
  both experiences empty and its comparison action disabled.
- Firefox and Safari mobile are **NOT RUN** for S7. Chromium's in-app native
  print UI was unavailable; native Safari supplied the print verification.
  No formal assistive-technology certification or public hosting is claimed.

Screenshots, runtime JSON and test logs remain outside tracked project files in
`/Users/srisanth/Documents/ChatGPT/Revive/s7-review-20261114/`. Captures include
`alternatives-desktop.jpg`, `alternatives-mobile.jpg`, `comparison-mobile.jpg`,
`report-desktop.jpg`, `report-mobile.jpg`, `backend-outage.jpg`,
`offline-report.jpg` and `print-preview-safari.png`. Actual response details are
in `runtime-examples.json`; these review artifacts must not be staged.

### Final repository verification and stop boundary

S7 is implemented and locally verified. All 12 protected frozen/staging/audit
hashes are unchanged; all 31 protected source-boundary files remain byte-identical.
The additive API changes preserve all eight existing S3/S6 handler ASTs, all
25 existing schema/helper ASTs and the exact prior schema byte prefix.

Final repository checks passed: 90 local Markdown links, 83 HTML references and
three CSS references; 25 Python files parsed and 36 JavaScript files syntax
checked. Fourteen ignore probes and sensitive-file, unintended-binary and Unicode
checks passed. `git diff --check` and the cached whitespace check passed.
Datasets, private model artifacts, credentials, evaluation records, screenshots
and generated review files are excluded from the changed source scope.

The branch is `feature/s7-alternatives-report` at approved S6 HEAD
`92a8e9357a699bd4fe02385f9fe1ee92e6d9e646`. Exactly **47 source/documentation/test
files** are changed: **31 modified and 16 new**, all unstaged; the index is empty.
S7 remains uncommitted. No frozen model, saved metrics, manifests, audit records,
financial assumptions or ML methodology was modified, and the 2014 holdout stayed
sealed. No S8 work, Kaggle publication, deployment, push or merge was performed.
Stop for owner review before staging or committing.


### Subsequent owner source-publication authorization — November 14, 2026

After the completed verification snapshot above, the owner explicitly requested
that the entire reviewed project be pushed to
`https://github.com/Vaddi-Srisanth/Revive.git`. This authorizes committing the
47 reviewed S7 source/test/documentation files and publishing the existing
S0–S7 Git history. The recorded unstaged/uncommitted status above describes the
pre-authorization snapshot; source publication is now being performed.

The original SDC-Project remote will be preserved under a separate name, with
the requested Revive repository becoming origin. Private datasets, frozen model
bytes, credentials, approval/evaluation records, review screenshots and generated
reports remain excluded. The reachable-history audit found no such content in
the prior nine commits. No merge, force push, model publication, public deployment
or S8 work is authorized by this source push. Stop after confirming the push.

## S7 accepted source closeout — 2026-11-14

S7 was accepted, committed and pushed as
`de8d13e81d6e063365f7470a91dcc2e2e477d2d5`. The clean approved history was
verified before creating `feature/s8-deployment`. Earlier uncommitted/in-progress
S7 source-publication statements above are historical and superseded by this
closeout and the separate subsequent S8 authorization.

The owner-selected `https://github.com/Vaddi-Srisanth/Revive.git` is private:
the authenticated GitHub API reports `private:true`, `visibility:private`, and
unauthenticated repository/raw-source requests return 404. The default branch
remains `feature/s7-alternatives-report`; nine remote heads are synchronized.
No repository visibility/default-branch change was made. Private source access
does not supply a live application, model-publication URL or evaluator access.

## S8 local readiness verified; owner review pending — 2026-11-14

The current owner request activates local deployment-readiness engineering and
the HOD handoff. The exact completed S7 specification is archived byte-for-byte
in `docs/slice-spec-s7.md`; the root slice now authorizes S8. The archive SHA-256
is `e7478a4a5d05fb73684400be040b1fd250644048f076a6015283eedeb72ddb90`.

Approach: one production ASGI app serves only the six pages/approved assets and
existing API routes on one origin. Add truthful `/readyz` while preserving
`/health`, default-disabled docs and S3–S7 contracts. Use exact Python 3.13.3,
unchanged pinned dependencies, a nonroot one-worker container, safe headers/logs
and a default-deny build/static boundary. Three hash-verified private serving
files enter only through a runtime mount, with a bounded Render text-secret
adapter and the original verified loader. No raw rows, credentials, evaluation
records or private model bytes belong in source, image layers or public files.

See `docs/s8-deployment.md` for official-provider price/capacity/cold-start/
private-file research and actual commands, and `docs/hod-demonstration.md` for
the problem, stakeholders, exact 11 inputs, class-1 versus policy/finance,
unchanged saved metrics/model selection, all three differentiators, fictional
rehearsal and submission checklist. The old `docs/AGENTS.md` duplicate is
explicitly labelled a historical S0 snapshot; root AGENTS remains authoritative.

### Executed automated and container checks

- Native arm64 macOS Python **3.13.3**: full Python suite **503 passed** in
  4.81 seconds, with 44 pre-existing Joblib/NumPy warnings. Full JavaScript:
  **223 passed, zero failed**. Ruff and pip check: **PASS**.
- The new bounded fictional `local_execution/check_readiness.py` verifies HTTPS or
  loopback origins, no credentials/redirects, readiness/health/metadata, real
  fictional assessment, missing FICO WITHHELD, S6 and finance-only alternatives.
  Its failure/contract coverage includes 77 focused tests within the full suite.
- The Linux **amd64** Docker image built under emulation on macOS arm64, with
  exact Python **3.13.3** and all frozen ML package versions. Both binary and
  Render-style base64 private mounts were tested read-only at **512MiB/0.5 CPU**,
  as UID/GID **1000**. Startup-to-ready was **4.211654 seconds** (binary) and
  **4.309396 seconds** (base64). No private bundle bytes were found in the image.
- Thirty actual fictional model requests at concurrency four matched the frozen
  probability 0.1553717735807111 within absolute tolerance 1e-12. Local warm
  latency: median **0.066219s**, P95 **0.085688s**, maximum **0.150399s**.
  Post-workload process high-water memory was **228,020 kB** (about 222.7MiB).
  These are local emulated-Linux operational observations, not hosted capacity,
  sustained-load certification or a Render SLA. Paid 512MB/0.5-CPU is a measured
  initial demo candidate, still requiring owner approval and on-host checks.
- Private/debug/source/traversal probes returned 404. Missing private bundle
  failed startup with exit 1 and a sanitized message. Logs contained startup
  messages without access/applicant-profile logs. The CI update runs complete
  suites/lint/dependencies and Linux Docker build on PR/manual dispatch only;
  remote CI is **NOT RUN** for the uncommitted S8 files, with no deploy/image push.

### Actual endpoint performance

Thirty fictional requests per endpoint at concurrency four in the same
512MiB/0.5-CPU emulated Linux amd64 environment met all local warm P95 goals:

| Endpoint | Median seconds | P95 seconds | Goal | Local result |
|---|---:|---:|---:|---|
| `/api/v1/assess` | 0.063693 | 0.088922 | <3s | PASS |
| `/api/v1/evidence/priority` | 0.002039 | 0.051920 | <8s | PASS |
| `/api/v1/alternatives` | 0.002768 | 0.010251 | <5s | PASS |

P95 is nearest rank ceil(0.95 × 30), the 29th sorted observation. The earlier
30-assessment figures above remain an initial smoke; this per-endpoint table
is the final comparable local measurement. Neither is a hosted SLA, public
cold-start observation or sustained-load certification.

### Final browser and recovery evidence

- Real production Chromium completed the core workflow, actual S5 income
  scenario, S6/S7 and report with CSP/worker/chart behavior intact. The actual
  15-minute TTL emptied Report; an edited request whose old transport resumed
  late did not render, and a zero-change recovery showed 0.00pp. Actual
  backend-pause 12-second timeout showed no fabricated results, enabled retry,
  and succeeded after backend resume/retry.
- Chromium **390×844** completed the mobile workflow without horizontal
  overflow. Keyboard Tab from FICO to utilisation showed visible focus. A real
  missing-FICO assessment preserved WITHHELD/null with USD 498.21 EMI, S6 8/9
  presence and FICO BLOCKING rank 1, four actual S7 financial rows under REVIEW,
  and a WITHHELD report whose old S5 section was correctly missing. Clear and
  refresh left Report empty, with no result text and printing disabled; back to
  Explore left both sections empty. Direct Report was also empty.
- Native **Safari 27.2** completed Overview, Assessment, Results, S5 fixed-income
  scenario (risk 16.35%, burden 33.29%), explicit DTI 25 (replacement debt USD
  1,125; burden 36.07%), reset/refresh, S6 complete 9/9, three alternatives and
  Report's honest missing-section fallback. Native production-CSP printing
  opened the three-page Letter preview with retained limitations.
- **Zen 1.24b/Gecko** completed a limited core Overview/Assessment/Results/Stability
  smoke from original risk 15.54% to scenario 16.35% and burden 33.29%.
  This is not official Firefox coverage: Firefox is not installed, Zen startup
  was slow, and remaining Gecko pages/printing were not run. Physical mobile,
  iOS/Android and Windows are **NOT RUN** for S8; no formal assistive-technology
  or comprehensive browser certification is claimed.

### Final integrity, hygiene and review state

All **12** frozen/staging/audit artifact pins are unchanged. All **70** existing
backend/ML/frontend behavior files remain byte-identical. The completed S7 archive
matches its original specification bytes, and ML_RESEARCH remains byte-identical,
including the original protocol and stored measured-results tail.

Repository checks passed: **117** local Markdown links, **83** HTML references,
**3** CSS references, **32** Python syntax/AST files, **36** JavaScript syntax
files and **19** private-file ignore probes. Sensitive-file, unintended-binary,
encoding and Git whitespace checks passed. Ignore rules additionally exclude
base64 Joblib files, manifest/audit filenames, secret and private-bundle paths.
No datasets, secrets, private model bytes, evaluation records or review outputs
are in the intended source delta.

Final branch: `feature/s8-deployment`, HEAD
`de8d13e81d6e063365f7470a91dcc2e2e477d2d5`. Exactly **28 files** changed:
**15 modified, 13 new**, all unstaged; the index is empty. No S8 commit/push,
merge, paid service or public deployment was performed.

Review screenshots, logs and runtime JSON stay outside the repository under
`/Users/srisanth/Documents/ChatGPT/Revive/s8-review-20261114/`. Prior S7 outputs
are dated reference evidence, separate from actual S8 production checks. No ML
methodology, stored metric, frozen artifact, manifest or audit record is changed;
the 2014 holdout stays sealed. Captures include `chromium-stability-desktop.jpg`,
`chromium-report-desktop.jpg`, `chromium-alternatives-mobile.jpg`,
`chromium-report-mobile.jpg`, `chromium-withheld-report-mobile.jpg`,
`chromium-direct-empty-mobile.jpg`, `chromium-timeout.jpg`,
`safari-stability.png`, `safari-production-print.png` and `gecko-stability.png`.

Public HTTPS deployment and a live application/API URL remain unapproved and
unverified. Kaggle publication remains deferred until nearer November 21, 2026,
with separate owner approval; Apache-2.0 and public visibility remain pending.
Owner actions still required: review/authorize the S8 source commit and push;
approve a paid Render plan (initial USD 7/month 512MB/0.5-CPU candidate, based on
local headroom rather than a hosted guarantee), private GitHub connection and
three secret files, and explicit public HTTPS deployment. Then execute external
TLS/readiness/browser checks and record the real live URL. Separately approve
near-deadline Kaggle publication, version, visibility and licensing; the source
URL, live API URL and Kaggle URL prove different deliverables.

No credentials/payment, public deployment, model publication, S8 commit/push/merge
or S9 work is authorized by preparing this local package. Stop for owner review.

## S8 approved local commit gate — 2026-11-14

The owner accepted the implementation and local production verification and
authorized only the reviewed S8 local source commit:
`feat: prepare REVIVE production deployment and HOD demonstration`.
The approved S7 baseline remains
`de8d13e81d6e063365f7470a91dcc2e2e477d2d5`; the dedicated branch is
`feature/s8-deployment`. Earlier S8 pending-review/stop-before-commit entries are
historical checkpoints superseded by this approval, not deployment permission.

The scope is exactly **28 files: 13 new, 15 modified**, reconciled against the
accepted S8 manifest. All source/test/configuration bytes initially matched the
accepted verification. Only documentation was then clarified for this commit:
Render's **combined 1 MB** secret-file limit, repeatable private runtime
provisioning and the current authorization boundary. The exact exported bundle
is **21,819 bytes** (8,373-byte base64 model including newline, 2,560-byte
manifest, 10,886-byte aggregate audit). Every startup verifies all three pinned
SHA-256 hashes before model deserialization; restart provisioning uses retained
private service configuration rather than a previous container's temporary
files. A larger future bundle requires a separately approved provisioning design
if it exceeds the combined provider or existing bounded-reader limit.

The accepted **503 Python / 223 JavaScript** passes are retained without a test
rerun because no implementation or test files changed. Final commit gating
rechecks the exact staged file list/diff, private-file/secret/approval/evaluation
exclusions, whitespace, all 12 protected hashes, all 70 prior behavior files and
the unchanged API contracts. Review evidence remains outside Git; the commit
hash and final clean status will be reported after the local commit succeeds.

Hosted deployment remains blocked on separate approval for provider/tier/cost,
private GitHub access, secret-file provisioning and the public HTTPS release,
followed by actual hosted readiness/restart/TLS/browser checks. No service,
credentials, payment, push, merge, model publication, retraining, holdout access
or S9 work is authorized. Stop after the local S8 commit for owner review.


## S8 accepted local source closeout — 2026-11-14

S8 was committed locally as `68979427f12d96189f8e894b8e326def08057633`,
`feat: prepare REVIVE production deployment and HOD demonstration`, with exactly
28 files (13 new, 15 modified) and a clean post-commit working tree. Staged
scope/diff, privacy/hygiene/whitespace and all twelve protected artifact hashes
passed; all seventy prior implementation files and API contracts were preserved.
The accepted 503 Python and 223 JavaScript passes were retained because only
documentation changed during that commit gate. Nothing was pushed, merged,
publicly deployed or published. Earlier S8 pending-commit entries are historical.
The exact S8 specification is archived in `docs/slice-spec-s8.md`.

## S9 authorized implementation — 2026-11-14

The owner activated a strict one-digit runtime mode switch and separate
experimental ML research from exact S8 commit
`68979427f12d96189f8e894b8e326def08057633`. The checkout was clean at that
baseline before creating `feature/s9-runtime-switch-research`.

Mode 1 preserves local frozen-model/FastAPI/Postman behavior. Mode 2 requires
explicit valid HTTPS hosted configuration and prefers same-origin routing.
Invalid mode or missing hosted configuration must fail clearly, without another
mode or a fabricated prediction. Public configuration contains no credentials
or private paths. A Kaggle Models URL is provenance/documentation only, not an
inference endpoint. All six existing HTML pages/seven experiences remain in scope.

The research workflow is isolated from production: approved development
2011–2012 and validation 2013 only, exact feature/target contract, locked protocol,
training-only preprocessing and disjoint 2013 calibration/selection halves.
Stacking uses three stratified shuffled development-only OOF folds, not a
within-development chronology claim. Experimental Logistic Regression, Random
Forest, justified/feasible stacking and optional
controlled PCA cannot replace or become selectable beside the frozen S2 model.
The consumed 2014 holdout, protected artifacts, saved metrics and approval/
evaluation records remain preserved. Actual measured results or blockers will
be recorded below after execution; no new research result is claimed here.

Implementation, full suites, both-mode integration, Docker, dependency/lint,
privacy/hygiene and artifact checks are pending execution for S9. S8 results
above remain dated S8 evidence rather than an S9 pass. Public host/API/Kaggle
URLs remain unavailable pending their separate owner approvals. No commit,
push, merge, paid service, public deployment or visibility change is authorized.


### S9 actual experimental research run — 2026-11-14

The fixed `revive-s9-development-validation-v1` experiment ran successfully in
approximately **12.1 seconds** using Python **3.13.3** and the unchanged pinned
ML environment. Existing owner authorization and input digests were verified.
Development contained **57,571** 2011–2012 rows; 2013 validation contained
**100,422** rows, split into **50,211** sigmoid-calibration and **50,211** disjoint
selection rows using the existing S2 seed-42 stratified partition. All base/meta
fitting stayed in development. Stacking used three development-only shuffled
stratified OOF folds with full preprocessing refit per fold, not chronological
OOF or self-fitted training probabilities. No new hyperparameter search occurred.

| Experimental candidate, sigmoid calibrated | ROC-AUC | Average precision | Brier | ECE10 |
|---|---:|---:|---:|---:|
| Fresh Logistic S2 recipe | 0.646458789 | 0.196548694 | 0.104909741 | 0.002094400 |
| Random Forest | 0.644638906 | 0.191799423 | 0.105144026 | 0.006306945 |
| Logistic + Forest stacking | 0.648863027 | 0.197448866 | 0.104933936 | 0.006245151 |
| Matched scaled-numeric Logistic control | 0.646420319 | 0.196602828 | 0.104910799 | 0.002028044 |
| Matched numeric PCA6 Logistic | 0.629334656 | 0.185516401 | 0.105576153 | 0.000612417 |

ECE10 is reported on the probability scale from ten fixed equal-width bins;
counts, observed rates and predicted rates, plus raw/calibrated metrics and log
loss, are retained in the private aggregate comparison record. The matched PCA
arms differ only by the numeric six-component reduction; categorical one-hots
bypass PCA. Parameters, seed 42, one-thread bounds, versions, split and workflow
hashes and protocol were recorded before/alongside execution.

These are actual exploratory reused-validation measurements, not independent
final-test evidence. Stacking improved ROC-AUC/AP in this run but had worse Brier
and ECE10 than the fresh Logistic baseline. Random Forest was worse on all four
reported measures. Numeric PCA6 had worse discrimination and Brier than its
matched control despite a smaller binned ECE10; ECE alone is not evidence of an
overall improvement. No candidate establishes an overall production improvement,
and none is promoted or made selectable. No uncertainty interval or significance
test was computed; small differences must not be described as significant.

The archived frozen S2 selection reference remains separate: ROC-AUC
0.646596615, AP 0.196684996, Brier 0.104903533. The fresh experimental recipe
refit is not exact reproduction parity with that archived result; the reason for
the small difference has not been established. It does not modify or invalidate
the verified frozen serving artifact, and no 2014 evaluation was repeated.

Private generated evidence is under ignored
`artifacts/s9-research/2026-11-14-fixed-v1/`, including `protocol.json`,
`comparison.json`, partition indices and run state. No experimental models,
row-level predictions or borrower profiles were serialized. Serving continues
with the original frozen Logistic Regression model. The holdout was not opened,
its consumed evaluation register was not changed, and all saved S2 scientific
results and production artifacts remain protected. Full runtime/regression and
final integrity checks are recorded separately after they actually execute.


## Owner-approved academic cleanup — 2026-11-14

The owner approved a cleanup implementation after the read-only proposal. The
existing uncommitted S9 draft was backed up outside tracked project files at
`/Users/srisanth/Documents/ChatGPT/Revive/cleanup-backup-20261114-202033` before
changing scope. The current branch is `codex/academic-cleanup`, based on the
accepted local S8 commit, with previous Git history preserved.

The application now uses the simple local entry point
`python local_execution/run_app.py` at `http://127.0.0.1:8000`, with root
`requirements.txt` including both unchanged dependency specifications. One process
serves six HTML pages/seven experiences and the existing FastAPI APIs. Backend
module names describe affordability, model loading, input validation, eligibility,
evidence and alternatives; `api_routes.py` separates route registration from the
short startup module. Frontend shared helpers are `api-client.js`,
`loan-contract.js` and `ui-components.js`. Business behavior must stay unchanged.

The uncommitted runtime switch and unnecessary default cloud/container launch
machinery are removed. Older Docker/Render/mode-switch statements in dated work
logs remain historical. The full original S8 deployment runbook is archived;
`docs/FUTURE_HOSTING.md` describes separate later hosting gates. Nine S0 planning
copies are retained under `docs/archive/planning-s0/`, with the old nested AGENTS
renamed `AGENT_RULES.md` so it is not active instructions. Root canonical docs,
S2–S8 slice archives, scientific records and HOD guide remain. The obsolete test
README placeholder is removed; current test commands stay in root TESTING.

`docs/CODE_WALKTHROUGH.md` maps real files/functions to each feature, includes a
Mermaid data flow and three-minute HOD explanation. The local Postman collection
is `tests/postman/revive-local.postman_collection.json`; run its fictional cases
in order so metadata and assessment establish later comparison context.

The isolated S9 research workflow, actual recorded exploratory metrics and all
scientific limitations are preserved. No new research training or 2014 evaluation
is part of cleanup. Actual regression and one-process integration results follow below;
final link/Git hygiene and protected-artifact checks remain pending until they
execute. No commit, staging, push, merge,
payment, public deployment, model publication or visibility change is authorized.


### Academic cleanup executed verification — 2026-11-14

- Full native Python **3.13.3** suite: **433 passed** in **4.44 seconds**, with
  **44 existing Joblib/NumPy deprecation warnings**. Command:
  `python -m pytest backend/tests machine_learning tests/frontend -q`.
- Full JavaScript suite: **223 passed, zero failed**, using
  `node --test tests/frontend/*.test.mjs`. Ruff and `pip check`: **PASS**.
- Actual `python local_execution/run_app.py` startup served loopback port **8000**.
  All **10** ordered fictional Postman-collection HTTP cases passed, including
  metadata/assessment, missing FICO, invalid term, inconsistent debt, a genuine
  hypothetical scenario, evidence and finance-only alternatives.
- Real frozen-model baseline remained probability **0.1553717735807111**, EMI
  **USD 498.2146471927679/month**, combined burden **29.96429294385536%**.
  This is actual current API output matching the trusted baseline, not a frontend
  fallback or a new portfolio/model-performance evaluation.
- All **six** direct HTTP HTML routes returned **200**. **Twelve** private/debug/
  abandoned-mode paths returned **404**. **Twenty** concurrent requests for
  renamed frontend assets passed. These HTTP checks are not visual browser tests.
- CUA browser navigation permission for the local port-8000 origin was declined.
  Consequently current live browser navigation, refresh and print preview are
  **NOT RUN**, and no new screenshots were created. Existing automated tests
  cover stale/reset/report/print-state behavior; prior S8 browser observations
  remain dated historical evidence and are not current cleanup visual passes.

Final documentation/link/Git hygiene and all twelve protected-artifact hash
comparisons are the remaining local checks. No new research training, 2014
holdout use, source publication, model publication, payment or public deployment
occurred. Cleanup remains uncommitted and awaits owner review; these passing
local checks do not constitute approval to publish or a live-host readiness claim.


### Latest owner scope: manual navigation, private setup and source push

The owner requested Finder/File Explorer navigation without needing an IDE,
short explanatory comments, one `00_FOLDER_GUIDE.txt` per project source folder,
and simple macOS/Windows setup. Twenty-one source folders currently have a
navigation guide; private/generated ignored directories were not traversed.
Guides list immediate source files, real key functions and HOD quick paths.
Existing font licenses and source notes remain intact.

The frozen model will remain private. Pulling source alone cannot supply model
bytes or genuine predictions; the owner supplies the trusted private serving
bundle separately. Native setup/import instructions and their actual verification
will be recorded once the concrete helper is complete. No model bytes or private
source rows are added to GitHub by this scope change.

The owner explicitly authorizes committing and pushing only the reviewed source
to the existing `https://github.com/Vaddi-Srisanth/Revive.git` remote on
`codex/academic-cleanup` after final verification. Earlier stop-before-commit/push
entries are historical checkpoints superseded only for that source action.
Default branch and repository visibility remain unchanged. No merge, release,
public deployment, Kaggle publication, payment or new training is authorized.
Commit/push and the final test/hash results are not yet claimed in this entry.


### Concrete native setup interface and platform correction

The setup interface is `local_execution/setup_local.py [--bundle PATH] [--check]`.
Its default owner-supplied ZIP is `REVIVE_PRIVATE_MODEL.zip` beside README;
the ZIP is ignored and never uploaded with source. Setup creates native
`.venv-revive`, installs root requirements and hash-verifies/imports exactly three
trusted serving files without Joblib deserialization. `run_app.py` automatically
uses that environment. Mac commands use `python3.13`; Windows uses `py -3.13`;
normal Python must be exactly 3.13.3. A source pull alone lacks the private model.

A real installation issue was identified: XGBoost CPU 3.2.0 has no official
macOS wheel. Current dependency markers therefore use `xgboost==3.2.0` on Darwin
and `xgboost-cpu==3.2.0` on Windows/Linux. Runtime metadata names the distribution
actually installed; the loader accepts only this same-version Darwin alias.
Core pins, trusted hashes/classes/features and frozen model bytes remain strict.
This is a platform packaging correction, not retraining or a scientific change.
Fresh native installation and updated full checks are pending actual results;
Windows/Linux native validation is not claimed merely from configuration.


### Actual fresh source-only native setup — 2026-11-14

A genuine first-run test succeeded in a fresh source-only copy at a path containing
spaces (`/private/tmp/REVIVE HOD First Run r0zt937k`). No existing private data or
artifacts directory was copied. The owner-supplied private ZIP was used with
`setup_local.py`, which created native `.venv-revive`, installed the reviewed
versions from official PyPI and imported exactly three independently hash-verified
serving files. A subsequent offline `--check` passed.

Normal frozen Logistic startup now avoids importing optional XGBoost training
code. It therefore needs no Homebrew/OpenMP or XGBoost Visual C++ runtime setup
step. The full historical ML test suite still needs the platform native runtime
for its optional XGBoost tests: macOS OpenMP, or Windows Visual C++ runtime when
absent. The three-OS GitHub matrix is configured for those checks but has no
executed CI result yet. All **33** pinned Windows wheel downloads were checked;
that proves package availability, not Windows native application execution.

All **21** source-folder guides now include the final setup helper and new setup/
model-loading regression files. No guide was created in private data/artifacts,
virtual environments or generated caches. Full fresh-suite counts and the final
reviewed source commit/push are still to be recorded after actual execution.
No zero-error guarantee or public hosting/model publication is claimed.
