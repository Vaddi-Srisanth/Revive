# REVIVE — Data Provenance, Rights, and Observation-Cutoff Evidence

**Document ID:** REVIVE-PROV-001 | **Version:** 1.0 | **Date:** 2026-11-15
**Scope:** documentation-only provenance record; no model, training, test-set, or backend changes.
**Status summary:**

| Gate component | Status |
|---|---|
| Archive identity and raw-data reproduction (accepted + rejected counts, cohort reconciliation) | **VERIFIED 2026-11-15** via the existing, unmodified `machine_learning/audit_raw.py` |
| Source licence evidence | **Redistributor label VERIFIED** (owner capture 2026-11-15: "CC0: Public Domain"); **upstream LendingClub rights NOT INDEPENDENTLY VERIFIED**; dataset version/date evidence PENDING ("Not specified" on page) |
| Declared outcome-observation cutoff | **UNVERIFIED** — empirically bounded only (see §3) |

## 1. Source lineage

- **Original data originator:** LendingClub (historical U.S. consumer-loan performance files combining origination-time borrower/loan fields with subsequently updated loan-performance fields).
- **Redistributor:** Kaggle dataset *All Lending Club loan data*, uploader `wordsforthewise`: https://www.kaggle.com/datasets/wordsforthewise/lending-club
- **Local archive identity (non-identifying):** one ZIP copy on the ML owner's development machine, **1,356,507,910 bytes, SHA-256 `b412cf8d26e30a6302cd5665f03d772987368ff15404e6987a5f910a0981da20`** (recomputed independently twice on 2026-11-15 with matching results). No local filesystem path is recorded in this document.
- **Local acquisition date:** 2026-11-11 (filesystem metadata only). This is the date the copy reached the development machine and is **not** the source snapshot or observation date.
- **ZIP members (packaging metadata):**

| Member (exact name) | Uncompressed bytes |
|---|---|
| `accepted_2007_to_2018q4.csv/accepted_2007_to_2018Q4.csv` | 1,675,133,810 (member SHA-256 `3eae03c28fd9d2e8a076ebeb73507e8d4d0f44d90500decdb0936e0933d1f36a`, streamed and hashed by the audit) |
| `rejected_2007_to_2018Q4.csv.gz` | 1,782,281,620 raw inside gzip (255,470,782 B compressed member) |
| `.gz`-compressed accepted member | 392,582,231 B |

- ZIP internal member timestamps read **2019-12-17**; these are packaging/build metadata of the redistributed bundle, **not** an observation cutoff.
- Independent background on the original LendingClub publication pattern: https://doi.org/10.1089/big.2018.0092 and https://harvard-iacs.github.io/2018-CS109A/pages/LendingClub_ProjectDescription.pdf . These establish the general source and historical update pattern, not the SHA-256 identity or snapshot date of the local bundle.

## 2. Rights and licence evidence

### 2.1 Redistributor licence label — VERIFIED (owner capture, 2026-11-15)

- The owner supplied a dated capture of the Kaggle dataset page for *All Lending Club loan data* (`wordsforthewise/lending-club`) showing the licence label **"CC0: Public Domain"**, usability 7.50, and "Expected update frequency: Not specified".
- The page's own context notes that the uploader no longer updates the data because LendingClub's current Terms of Service restrict re-downloading, with possible takedown risk. This is recorded as part of the capture.
- Status: the **redistributor's displayed licence label** is verified as of the capture date. The owner should additionally save the capture privately and record its hash; display evidence as supplied is recorded here.

### 2.2 Upstream LendingClub rights — NOT INDEPENDENTLY VERIFIED

- A redistributor's Kaggle label does **not** by itself prove that LendingClub, as original creator, granted identical downstream rights to every field or record, nor that the historical files were originally published under CC0. The captured page's TOS note actively suggests original-source terms are restrictive.
- Upstream rights therefore remain **PENDING** and require adjudication by the research owner (and, where applicable, faculty) before any redistribution or publication beyond private academic use of this local copy.
- **Publication policy:** do not commit or publish borrower-level rows, source ZIPs, identifiers, raw split exports, or sensitive audit logs. Publication of the trained Joblib artifact is a separate owner decision with its own visibility and licence review.

## 3. Snapshot date versus observation cutoff

| Time concept | Meaning | Status |
|---|---|---|
| Loan issue-date coverage | Origination range represented by the file | Filename claims `2007_to_2018Q4`; the audit reproduces the documented cohort from it (§4) |
| Kaggle upload/update date | When the redistributed bundle was posted/updated | Not independently verified; ZIP member timestamps do not establish this date |
| ZIP packaging timestamps | Internal member timestamps in the redistributed archive | 2019-12-17; packaging metadata only, not a verified Kaggle upload/update date or outcome cutoff |
| Local acquisition date | When the ZIP reached the development machine | 2026-11-11, filesystem metadata only |
| **Performance-observation cutoff** | As-of date on which `loan_status`/payment fields were last refreshed | **UNVERIFIED as an authoritative declaration.** Empirical bound only: max `last_pymnt_d` = **2019-03** (n=2,258,241) and max `last_credit_pull_d` = **2019-04** (n=2,260,596) across the whole accepted file, recorded in `data/audit/supplementary_aggregates.json` (local, gitignored) |

**Interpretation limit:** `2018Q4` denotes origination coverage, not outcome observation. The measured maxima show the bundle's performance fields were refreshed at least through **2019-03/2019-04**, consistent with a late-2019 redistribution of a LendingClub quarterly build. These maxima are **bounds, not an authoritative global cutoff** — they do not establish uniform per-loan observation through a specific date, and no declared source note has yet been captured. Until owner-supplied source evidence exists, any fixed-horizon interpretation must keep the maturity/selection limitation visible. Do not invent a date or relabel an unknown cutoff as verified.

## 4. Defensibility of the REVIVE cohort — VERIFIED reconciliation

The documented modelling cohort selects funded, resolved, 36-month loans issued 2011–2014 with exactly two terminal labels: `Fully Paid` (0) and `Charged Off` (1). The 2026-11-15 run of the existing, unmodified `machine_learning/audit_raw.py` against the identified archive reproduced **every** documented figure exactly (report: `data/audit/accepted_report.json`, local and gitignored):

| Benchmark | Documented | Measured 2026-11-15 |
|---|---|---|
| Raw accepted rows | 2,260,701 | **2,260,701** |
| Raw rejected rows | 27,648,741 | **27,648,741** (aggregate row count, see note below) |
| Selected cohort total | 320,563 | **320,563** |
| Fully Paid / Charged Off | 278,468 / 42,095 | **278,468 / 42,095** |
| 2011 (dev) | 12,602 / 1,499 | **12,602 / 1,499** |
| 2012 (dev) | 37,567 / 5,903 | **37,567 / 5,903** |
| 2013 (validation) | 88,044 / 12,378 | **88,044 / 12,378** |
| 2014 (holdout) | 140,255 / 22,315 | **140,255 / 22,315** |
| Duplicate IDs (repeated / missing / cross-split) | — | **0 / 0 / 0** |
| Feature-quality anomalies | — | only `emp_length` missingness (555/1,729/4,995/9,646 by year) and `revol_util` missingness (7/41/56/77); **zero** invalid numerics, zero unexpected sentinels |

The rejected-row figure is an aggregate **count-only** measurement (streamed CSV row count, recorded in `data/audit/supplementary_aggregates.json`); the approved audit tool audits the accepted member only, and no rejected-row feature audit exists or is required by the current gates. The rejected count and the two field maxima were produced by a one-off, read-only, aggregate-only streaming pass over the identified archive (count the rejected member's data rows; track the maximum parsed `last_pymnt_d`/`last_credit_pull_d` month and its non-empty row count). That measurement script is deliberately **not part of this repository** (no duplicate audit infrastructure); the local JSON evidence is gitignored, so these two figures are reproducible only on the owner's machine.

**Why the restriction is useful:** observed labels concern historical repayment outcomes for funded loans; rejected applications have no comparable realized repayment label and are not used as negatives or defaults. Restricting to the 36-month product matches the supported inference contract (`term_months=36`). Issue-year splits preserve time direction: development 2011–2012 (57,571); calibration/validation 2013 (100,422); final test 2014 (162,570), already consumed once for the frozen S2 evaluation and sealed against further evaluation or model selection. Excluding unresolved statuses avoids treating active loans as terminal. An 11-feature explicit allowlist reduces post-outcome and lender-pricing leakage exposure.

**Limitations that must remain visible:** resolved-funded-only selection induces selection/maturity bias; the declared observation cutoff is unverified (bounded at ≥ 2019-03/2019-04); historical `loan_amnt` may reflect lender adjustment; credit-bureau field timestamps and debt conventions are incompletely established. The model does **not** estimate risk for declined applicants, non-36-month terms, present-day products, or real approval decisions. A 2014 holdout result does not justify changing the already-frozen model or rerunning test-set-based selection.

## 5. Verification evidence register

| Evidence item | Status | Value / reference |
|---|---|---|
| Local ZIP exists, identified by hash (non-identifying) | **VERIFIED** | 1,356,507,910 B; SHA-256 `b412cf8d…da20` (§1) |
| ZIP SHA-256 | **VERIFIED** | `b412cf8d26e30a6302cd5665f03d772987368ff15404e6987a5f910a0981da20` |
| Accepted CSV member name and SHA-256 | **VERIFIED** | `accepted_2007_to_2018q4.csv/accepted_2007_to_2018Q4.csv`; `3eae03c28fd9d2e8a076ebeb73507e8d4d0f44d90500decdb0936e0933d1f36a` |
| Kaggle page licence/terms screenshot + date | **VERIFIED (display)** | owner capture 2026-11-15: licence label "CC0: Public Domain"; preserved-copy hash pending owner save |
| Upstream LendingClub rights | **NOT INDEPENDENTLY VERIFIED** | requires owner/faculty adjudication (§2.2) |
| Kaggle dataset version / as-downloaded snapshot evidence | **PENDING** | page declares "Not specified" update frequency |
| Performance-observation cutoff (declared) | **UNVERIFIED** | empirical bounds only: max `last_pymnt_d` 2019-03, max `last_credit_pull_d` 2019-04 |
| Raw accepted/rejected counts | **VERIFIED** | 2,260,701 / 27,648,741 |
| Selected cohort and per-year reconciliation | **VERIFIED** | §4 table (exact match, `historical_benchmark_matched: true`) |
| Feature timing and units reviewer sign-off | **OPEN** | owner acknowledgement recorded 2026-11-15; formal independent review still required |
| Owner/reviewer approval | **PARTIAL** | owner adjudications recorded 2026-11-15 (§7); faculty review pending |

## 6. Closure criteria

Provenance may be marked **CLOSED** only when: the exact local bundle is identified by hashes (**met**), usable rights are documented with saved evidence (**redistributor label verified; upstream adjudication open**), the observation cutoff is established from source evidence or explicitly adjudicated as an unresolved validity limitation by the research owner/faculty (**bounded, not closed**), and the selected-cohort and feature-timing conclusions are reviewed (**counts reviewed; timing sign-off open**). Until then, all model and product documents must keep the source-timing and rights caveats visible. Owner adjudications recorded on 2026-11-15 (§7) document the limitations but leave this gate OPEN pending faculty review.

## 7. Research-owner adjudications recorded (2026-11-15)

The research owner recorded the following adjudications. None of them closes
the provenance gate, and none constitutes verified legal clearance.

- **Interim private-academic-use risk control — upstream rights OPEN pending
  faculty review.** Keep the repository private; do not redistribute the raw
  LendingClub dataset; do not publicly distribute model artifacts derived from
  the dataset without appropriate review; keep Kaggle's displayed CC0 label
  documented separately from unverified upstream rights; do not claim that
  private academic use automatically resolves licensing or contractual
  obligations. This is an interim risk-control decision, NOT verified legal
  clearance or final rights adjudication.
- **Outcome-observation cutoff — documented research validity limitation.**
  The authoritative cutoff remains UNVERIFIED. The observed maxima
  (`last_pymnt_d` = March 2019, `last_credit_pull_d` = April 2019) are
  field-specific empirical observations, NOT a verified global cutoff or
  guaranteed observation boundary. The implications for outcome maturity,
  cohort selection and interpretation of the 36-month results must stay
  visible. This closes only the documentation-and-acknowledgement task; it
  does not establish a verified cutoff date or close the overall provenance
  gate. Faculty review preserved where applicable.
- **Five feature-timing findings — acknowledged as documented historical
  dataset observations and limitations** (DTI era-dependent boundaries;
  historical $35,000 loan amount cap; observed 660 FICO lower boundary;
  extreme annual-income observation; rare home-ownership categories),
  retained because their measurements are supported by the existing audit
  evidence. This is NOT final scientific or faculty sign-off: the formal
  feature-timing review gate remains OPEN until feature definitions,
  prediction-stage availability and unresolved timing assumptions have been
  independently reviewed. No change to the model, eligibility rules or
  evaluation results is implied or made.

Faculty review remains pending (target 2026-11-21). Until faculty review and
final rights adjudication complete, the provenance gate stays OPEN.

## References

1. Kaggle redistributor page: https://www.kaggle.com/datasets/wordsforthewise/lending-club
2. LendingClub data in teaching/research (quarterly historical extracts): https://doi.org/10.1089/big.2018.0092
3. Harvard course description of loan-performance fields and changing status: https://harvard-iacs.github.io/2018-CS109A/pages/LendingClub_ProjectDescription.pdf
4. Independent research-source lineage description: https://jaredsmurray.github.io/intro-stats/appendix_data.html
