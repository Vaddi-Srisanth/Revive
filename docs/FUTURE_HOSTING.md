# Optional future hosting

The academic application runs locally with `python local_execution/run_app.py`; hosting
is not required for its local demonstration or Postman checks. No public service,
payment, source-visibility change, private model upload or Kaggle publication is
authorized by the current cleanup.

If the owner later approves hosting, prefer one HTTPS origin serving the same
six frontend pages and FastAPI. Use exact Python 3.13.3 and the existing pinned
requirements. Privately provision only the trusted frozen Joblib, manifest and
aggregate audit; keep them outside public static files, source control, logs and
build outputs. Verify pinned SHA-256 values before deserializing the model, then
verify readiness and the genuine fictional case after each startup/restart.
Do not add a second model-loading implementation or substitute a cached score.

The provider, costs, private repository access and secure repeatable provisioning
need a separate review. A future Render selection must account for its combined
1 MB secret-file limit; a larger model cannot simply be put into text secrets.
The earlier S8 three-file export was 21,819 bytes, a dated observation about that
specific frozen bundle, not an unrestricted large-model deployment method.

After approval, test public TLS/redirects, readiness, all page/API journeys,
missing evidence, failure/retry, browser behavior, private-path denial, logs,
restart integrity and actual resource use. Record the deployed commit and real
application URL before calling it live. No cloud configuration or container
launch procedure is part of the default academic startup.

The [full historical S8 runbook](archive/s8-deployment.md) is retained for audit;
its former Docker/Render files and launch commands are historical, not current
instructions. The [HOD guide](hod-demonstration.md) preserves the submission
checklist and genuine model limitations.

A separately approved Kaggle Models URL/version is model provenance/publication,
**not an inference endpoint**. Kaggle publication remains deferred until nearer
November 21, 2026; visibility and licensing still require explicit owner choices.
A source repository URL, a live application URL and a Kaggle model URL prove
different deliverables.
