# S9 isolated experimental ML comparison

This offline research workflow is separate from the trusted frozen S2 production
model. No experimental estimator can be selected by the API or browser. It never
loads or overwrites the production Joblib and never opens the 2014 holdout or its
consumed evaluation register. The original S2 protocol and measured-results record
remain unchanged.

## Declared protocol

Use the existing owner-approved, hash-verified canonical development partition
(2011–2012, 57,571 rows) and validation partition (2013, 100,422 rows). The existing
local research grant and pinned S1 audit must validate before any fitting.
There are no arbitrary CSV/model input CLI options. If those private inputs or
the valid authorization are unavailable, the command fails rather than creating
fabricated results. All real-row files and private records remain ignored.

Seed 42 and one thread are fixed. Reuse S2's seed-42 stratified 50/50 subdivision
of 2013: sigmoid calibration uses 50,211 rows and reporting uses the disjoint other
50,211. **The reporting subset was already used for S2 selection**; these are
reused exploratory validation comparisons, not a new independent final test.
No 2014 results, model-family selection or production replacement are authorized.

Fixed candidates, without a new hyperparameter search:

- Fresh reproduction of the selected S2 Logistic Regression recipe: C=0.1,
  max_iter=1000, original training-only preprocessing and sigmoid calibration.
  This fits a separate in-memory estimator; it does not refit the frozen object.
- Random Forest: 100 trees, maximum depth 8, minimum leaf size 20, sqrt feature
  sampling, random_state=42, n_jobs=1. The original missing-utilisation/category
  preprocessing is fit on development; the other numeric inputs are unscaled.
- Optional bounded stacking: full Logistic and Random Forest pipelines, three
  shuffled stratified **development-only** folds, Logistic meta-estimator C=1,
  max_iter=1000, seed42, probability stacking with no raw-feature passthrough.
  The meta-model fits out-of-fold predictions; each preprocessing pipeline is
  refit inside its own fold. These inner folds are **not chronological OOF**.
  The primary temporal boundary remains all base/meta fitting in2011–12 and
  calibration/reporting in2013. Feature-only inputs omit issue dates; their row
  order is never assumed to be chronological.
- Optional controlled PCA: numeric-only imputation, scaling and six principal
  components, with a matched all-numeric-scaled no-PCA Logistic control. Both use
  C=0.1. Category one-hots bypass PCA. Comparing these two matched arms isolates
  this dimensionality reduction; comparing PCA directly with the frozen recipe
  would also change numeric preprocessing. PCA/scalers/imputers fit only on
  development data.

The dummy predicts development prevalence. Every candidate reports raw and
sigmoid-calibrated ROC-AUC, average precision, Brier score, log loss, prevalence,
mean probability, mean-prediction-minus-observed gap in percentage points, and
ten equal-width reliability bins with counts (including empty bins) and ECE10.
Lower Brier alone does not establish better calibration. ECE depends on binning;
rare bins require caution. No significance test, confidence interval, fairness
certification, causal effect or improvement in real lending is claimed.

## Run privately

Use exact Python3.13.3 and the unchanged project requirements:

```bash
python -m machine_learning.s9_research --output artifacts/s9-research/unique-run-name --include-stacking --include-pca
```

The existing private grant defaults to `data/s2-approvals/research.json`. The
workflow validates its purpose/source/scope/audit/split digests through the
existing authorization helper. It checks development/validation hashes before
and after loading. That helper may inspect sealed-role path identity and audit
digest metadata, but does not open or deserialize the 2014 file. There is no
new evaluation authorization and the consumed register is never accessed.

Only a new direct run directory under ignored `artifacts/s9-research/` is allowed;
production directories, existing runs, symlink escapes and traversal are rejected.
The declared `protocol.json` and a started run state are published before fitting.
Interrupted/failed runs remain visible and cannot be overwritten under the same
name. On success, aggregate `comparison.json`, `validation_indices.json` and
completed `run_state.json` are written atomically with private permissions.
Runtime versions, seed/hyperparameters, input digests and workflow digest are
recorded. No row-level predictions, profiles or model binaries are saved.

These generated/private files must not enter Git, Docker, static routes or the
frontend. The application continues to use only the existing frozen Logistic
Regression pipeline regardless of experimental results. Publishing any trained
artifact remains a separate owner gate.

## Actual result record — November 14, 2026

The command above completed in the native macOS arm64 Python3.13.3 environment
with the unchanged pinned dependencies, including scikit-learn1.8.0. The private
run directory is `artifacts/s9-research/2026-11-14-fixed-v1/`. Both optional arms
were enabled. The completed records contain full raw/calibrated results, all ten
reliability bins and counts, input/workflow hashes, runtime versions, declared
protocol and partition indices. No model binaries or row predictions were saved.

Development contained **57,571** rows and 2013 validation **100,422** rows. The
disjoint reporting half contains **50,211** rows with **6,189** positives
(12.325984% observed charge-off share). These are real historical aggregate
results from the permitted reused 2013 subset, not synthetic-test metrics.

| Same-run calibrated candidate | ROC-AUC | Average precision | Brier | Log loss | ECE10 (fraction) |
|---|---:|---:|---:|---:|---:|
| Fresh Logistic S2 recipe | 0.646459 | 0.196549 | 0.104910 | 0.359092 | 0.002094 |
| Random Forest | 0.644639 | 0.191799 | 0.105144 | 0.359502 | 0.006307 |
| Logistic + Forest stacking | 0.648863 | 0.197449 | 0.104934 | 0.358772 | 0.006245 |
| Matched scaled-numeric Logistic control | 0.646420 | 0.196603 | 0.104911 | 0.359108 | 0.002028 |
| Matched numeric PCA6 Logistic | 0.629335 | 0.185516 | 0.105576 | 0.361671 | 0.000612 |

The corresponding raw results were:

| Raw candidate | ROC-AUC | Average precision | Brier | Log loss |
|---|---:|---:|---:|---:|
| Development-prevalence dummy | 0.500000 | 0.123260 | 0.108095 | 0.373498 |
| Fresh Logistic S2 recipe | 0.646459 | 0.196549 | 0.105096 | 0.359867 |
| Random Forest | 0.644639 | 0.191799 | 0.105328 | 0.360855 |
| Logistic + Forest stacking | 0.648863 | 0.197449 | 0.105091 | 0.359353 |
| Matched scaled-numeric Logistic control | 0.646420 | 0.196603 | 0.105093 | 0.359864 |
| Matched numeric PCA6 Logistic | 0.629335 | 0.185516 | 0.105658 | 0.361974 |

For context, the **archived existing frozen production Logistic baseline** has
the following previously stored S2 selection metrics. These are copied reference
measurements from the existing selection report, not newly generated predictions:

| Archived S2 reference | ROC-AUC | Average precision | Brier |
|---|---:|---:|---:|
| Frozen Logistic, stored 2013 selection | 0.646597 | 0.196685 | 0.104904 |

The fresh fixed-recipe Logistic refit differs slightly from that archived
reference; it is not claimed as a bitwise replay or production inference parity
check. The source of this small refit difference has not been established. All
same-run candidate comparisons use the newly fitted Logistic control, while the
live application continues to use the original unchanged frozen artifact.

Random Forest has lower discrimination and worse Brier than the same-run
Logistic. Stacking has slightly higher ROC-AUC/AP but worse Brier and ECE10;
these small reused-validation differences do not establish overall superiority
or significance. PCA loses discrimination and worsens Brier against its matched
control despite lower ECE10, illustrating why one calibration statistic cannot
select a model. There is **no production promotion or claim of demonstrated
generalization improvement**. No 2014 file was opened or used.

The synthetic workflow regression suite passed **17 tests** and Ruff passed.
Synthetic tests establish implementation behavior only; they are separate from
the actual aggregate research measurements above.

## Focused verification

```bash
python -m pytest machine_learning/s9_research -q
python -m ruff check machine_learning/s9_research
```

Tests use labelled synthetic frames and temporary fixture paths. They cover
development-only fitting including full stacking folds, calibration separation,
determinism, feature order, finite metrics, private output boundaries, hash gates,
pre-fit protocol publication, interruption records and no holdout/model CLI path.

The design follows the existing [research protocol](../../ML_RESEARCH.md),
[S2 protocol](../S2_PROTOCOL.md), and scikit-learn's versioned documentation for
[stacking](https://scikit-learn.org/1.8/modules/generated/sklearn.ensemble.StackingClassifier.html)
and [calibration](https://scikit-learn.org/1.8/modules/calibration.html).
