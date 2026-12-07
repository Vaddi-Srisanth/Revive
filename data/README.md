# Data component

Only this guide and `samples/` are safe to share. Samples are fictional API examples, not borrower rows. The source dataset is the historical LendingClub archive redistributed on Kaggle; see ../docs/data-provenance.md.

The offline workflow is machine_learning/audit_raw.py → machine_learning/build_dataset.py → machine_learning/train_model.py. It audits and prepares the approved historical development (2011–2012) and validation (2013) partitions. The 2014 final holdout was evaluated once and remains sealed. Do not run training or evaluation during a demonstration. Private files stay at their existing ignored paths; no private dataset or audit record was moved. The frozen model remains outside this component in the ignored artifacts directory.
