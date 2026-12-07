# S2 protocol and research gate

## Source and permitted use

Candidate listing: https://www.kaggle.com/datasets/wordsforthewise/lending-club.
The listing is named All Lending Club loan data. The downloaded archive is
`archive (2).zip` (1,356,507,910 bytes). The audited member is
`accepted_2007_to_2018q4.csv/accepted_2007_to_2018Q4.csv`
(1,675,133,810 uncompressed bytes). The listing did not expose readable
license metadata in this review, the dataset metadata API was inaccessible,
and the generic Kaggle terms page yielded no applicable dataset-specific
permission. The archive revision and original distribution terms are unverified.

S1 SHA-256 evidence:

- Archive: `b412cf8d26e30a6302cd5665f03d772987368ff15404e6987a5f910a0981da20`.
- Uncompressed accepted member: `3eae03c28fd9d2e8a076ebeb73507e8d4d0f44d90500decdb0936e0933d1f36a`.

| Use | Decision |
|---|---|
| Local educational research on real rows | Blocked pending revision-specific permission evidence or documented authorization from a rights holder and explicit owner approval. |
| Redistribution of row-level data | Outside approved scope. Keep all rows local. |
| Publication of trained artifacts | Separate approval and source-term review required. |

The observation cutoff is unknown. Study scope is historical funded,
resolved 36-month loans. Listed loan amount can include a lender reduction.
The historical DTI definition excludes mortgage and the requested Lending
Club payment and uses self-reported monthly income. Archive-specific bureau
snapshot timing remains unverified. These limitations constrain retrospective
interpretation and prevent claims of validation for real lending approvals.
Historical field reference: https://www.kaggle.com/c/lending-club/data.

## Frozen experimental protocol

Use 2011–2012 development, a 50% stratified calibration partition of 2013,
the remaining 2013 rows for selection, and 2014 for one final evaluation
after freezing. Save only row positions for validation partitions. Seed 42
governs the split, three shuffled stratified development folds and estimator
randomness. Grid search optimizes raw Brier on development folds. Logistic
regression uses C in {0.1, 1, 10} and at most 1,000 iterations. CPU XGBoost
uses depth in {2, 4}, trees in {50, 100}, histogram training and one thread.
Both use one-hot categories and a development-fold utilisation median plus
indicator. Logistic scales the other numeric predictors. Dummy predicts the
development prevalence. Calibrate the fitted logistic and boosted models
with sigmoid on the calibration partition. Evaluate raw and calibrated
predictions on the separate selection partition.

Eligible candidates must beat dummy Brier and exceed dummy average precision.
If both are eligible, choose logistic unless boosted Brier improves by at
least 0.001 and its AP falls by at most 0.01. If only one is eligible choose
it. With no eligible model, keep selection evidence without a model artifact.
These margins are project heuristics. Report ROC-AUC, AP, Brier, log loss,
prevalence, mean probability and ten-bin reliability with counts. No operational
cutoff is selected. Final evaluation is descriptive. A separate scientific
acceptance decision is required before S3, especially if final calibration
or discrimination is weak.

## Manifest and trusted local evaluation

The version 1 JSON manifest records the protocol identifier and frozen state,
synthetic scope, selected estimator, feature order and units, label map and
positive class, term, years, seed and thread limit, calibration and partition
settings, missingness treatment, grid and selection rule, runtime versions,
and SHA-256 for input splits, model, selection report and partition indices.
The operator retains the manifest hash independently. Evaluation verifies
that digest and the hashes of the test data and local companion files before
loading Joblib. The digest authenticates the artifact only when obtained from
a trusted build. Load only artifacts you control. The training CLI accepts a
sealed test digest and has no option to open the test CSV. Synthetic mode rejects project data paths and known S1 split fingerprints.

Run the following only with fictional fixture paths and an ignored output path:

    python -m machine_learning.train_model --synthetic --development DEV --validation VAL --test-sha256 HASH --output artifacts/s2-synthetic
    python -m machine_learning.evaluate --synthetic --manifest artifacts/s2-synthetic/model_manifest.json --manifest-sha256 HASH --test TEST --evaluation-authorization GRANT

The CLI publishes selection metrics, validation indices and, when eligible,
a manifest and Joblib file. Final metrics include the calibration table.
Synthetic results establish implementation behavior.

## Local authorization and output boundaries

The owner creates a local training authorization only after approving the
source-use evidence. Store it in ignored local storage. The JSON fields are
purpose (local-educational-training), approved_by, use_basis and audit_sha256.
The digest must come from the reviewed S1 audit. Invoke
`python -m machine_learning.train_model --training-authorization GRANT --output artifacts/RUN`.
The command uses the fixed development and validation paths under
`data/s1-review-splits/`. It rejects file overrides and binds each input to
its audit hash. The final-test digest comes from the audit metadata.

After reviewing the frozen model, the owner separately issues a JSON grant
with purpose (final-evaluation), approved_by, authorization_id,
manifest_sha256 and test_sha256. Obtain the approved manifest digest
independently from the run directory. Invoke
`python -m machine_learning.evaluate --evaluation-authorization GRANT --manifest artifacts/RUN/model_manifest.json --manifest-sha256 HASH`.
Synthetic CLI evaluation also needs a final grant and uses --synthetic --test TEST.

Both commands resolve their output paths under ignored artifacts/ before
writing. The evaluation register at data/s2-evaluation-register.jsonl records
the grant, manifest and test digests, time and execution status. A started
entry consumes the attempt even if execution fails or is interrupted.
An exclusive local lock prevents simultaneous writes. Preserve the register
and review an interrupted run before taking any recovery action. This is an
operational safeguard that assumes control of local files and the machine.
An edited or deleted register can defeat it.

With the pinned Joblib 1.5.3 and NumPy 2.5.4, loading emits a deprecation
warning for assignment to array.shape. Synthetic prediction parity passes.
Recheck compatibility and parity before changing either pin.

## Owner records and recovery

The owner identified the candidate Kaggle listing at
https://www.kaggle.com/datasets/wordsforthewise/lending-club and its displayed
CC0: Public Domain license. Record this as available source-use evidence.
The owner still needs to confirm that it applies to the audited archive and
approve local fitting. Redistribution and artifact publication remain
separate decisions.

The configured owner record is data/s2-approvals/research.json. In addition
to the training grant fields above, record source (the exact listing URL),
scope (retrospective-educational), decision_date (YYYY-MM-DD), and
split_sha256 (development, validation and test digests from the reviewed
audit). The separately approved evaluation record is
data/s2-approvals/evaluation.json. Synthetic CLI evaluation uses
data/s2-approvals/synthetic-evaluation.json with purpose synthetic-evaluation
and its own register under artifacts/. Synthetic unit tests use temporary
fictional records. Keep these local files under owner control. approved_by
is an audit label and provides no independent authentication.

Keep the holdout inaccessible to the training account wherever possible.
Training checks the fixed S1 roles and rejects paths and filesystem aliases
to the holdout before reading inputs. Synthetic mode can reject a byte
copy elsewhere by fingerprint, which requires reading its bytes. Do not
put real data in the synthetic workspace.

The real register keys the approved Lending Club 2014 holdout by its fixed
identity and hash, including across manifests. Metrics are serialized in a
temporary file and then published atomically. After an interruption, confirm
that no evaluator is running, preserve the register and output evidence,
and review the recorded digests. Only the owner should clear a confirmed
stale lock. A started, failed, or uncertain attempt stays consumed. If the
register is malformed, stop and preserve it for owner review. Record the
incident and recover a complete verified report if available without
reopening the holdout.
