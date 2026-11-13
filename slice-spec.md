# Active slice S3.5A — Documentation and private-package closeout

Deadline: November 21, 2026. The root planning documents are authoritative.
The completed S3 specification is archived in docs/slice-spec-s3.md.

Reconcile the nine planning documents, freeze the S4 design contract, verify
the existing local ignored Kaggle package without publishing it, and document
academic and hosting readiness. Stage only reviewed S3.5A documentation in Git;
never stage model artifacts, datasets, secrets, private approvals or evaluation
registers. Preserve all existing work and S0–S3/frozen scientific results.

S3.5A closes documentation and private-package preparation independently of a
published Kaggle URL. Publication is deferred until closer to November 21,
2026 and requires separate owner approval. Public visibility and Apache-2.0
licensing are pending decisions. Do not claim Kaggle account-side private
status has been verified. This work performs no upload, publication, push,
merge or deployment and does not alter S3 inference behavior.

After reviewed consistency, whitespace, hygiene and existing test checks pass,
commit only the approved documentation with the requested S3.5A message. Then
create feature/s4-frontend from that local baseline, preserving existing
branches and commits, and prepare the S4 implementation plan for owner review.
S4 can proceed independently using the unchanged local FastAPI backend.

S4 will deliver the first three pages in docs/s4-design.md. S5 starts with
Decision Stability; S6/S7 deliver the remaining feature pages. Random Forest,
stacking and PCA remain optional exploratory research. Do not retrain, reopen
the 2014 holdout, change the frozen model/contracts, or implement S4–S7 code.
Stop after the closeout report and S4 plan; await review before implementation.
