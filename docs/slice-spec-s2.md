# REVIVE active slice — S2 synthetic model training

S1 baseline is 4f7b06d5f2b1e68659b2d9894de6eda45aef8bc0.
S2 approval covers dependency checks, synthetic implementation and research documentation.
Real Lending Club fitting and evaluation require a documented use basis and explicit owner approval.

See machine_learning/S2_PROTOCOL.md for the frozen protocol and manifest. Use the exact S1
predictor contract, keep all learned preprocessing inside development folds,
and isolate calibration, selection and the sealed final evaluation. Hosted CI
uses synthetic inputs. Local outputs belong under ignored artifacts/.
S3, deployment and publication are outside this slice.

An owner-approved local training grant and verified S1 audit digest are
required for the fixed development and validation inputs. Final evaluation
requires a distinct grant and an independently approved frozen manifest
digest. The local register consumes each authorized experiment attempt.

Owner records live at the fixed paths described in machine_learning/S2_PROTOCOL.md.
Keep the real holdout unavailable to the training process where possible.
The real evaluation register tracks the fixed holdout across manifests.
