# REVIVE active slice — S1 dataset audit

Integration owner approved activation after S0 commit 2159470. The S0 specification
and planning snapshots under docs/ are historical. The root documents govern S1.

Audit the approved accepted CSV directly from the local ZIP. Reconcile the
2011–2014, 36-month, Fully Paid/Charged Off cohort before cleaning. Stop split
publication on any historical count discrepancy. Audit source rights, cutoff,
feature timing, units, duplicates, missingness and anomalies. Keep 2014
diagnostics to predeclared aggregate counts, missingness and integrity.

Use the exact eleven predictors in ML_RESEARCH.md. Keep target and split
metadata distinct from predictors. Preserve zero, map missing employment to
Unknown and leave missing utilisation blank. Report anomalies before proposing
cleaning. Use development data only for learned rules. No fitting in S1.

Code scope is ml/audit_raw.py, ml/build_dataset.py and ml/test_science.py.
Document lineage, decisions and evidence in ml/data_dictionary_review.md,
ml/README.md and status.md. CI runs fictional ZIP/CSV tests on Python 3.13.3.
Keep real archives and derived records out of Git. Write local outputs under data/.
S2, model artifacts, inference routes and frontend are outside this slice.
