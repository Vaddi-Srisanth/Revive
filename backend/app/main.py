"""Create the API and verify the trusted model during application startup."""

# HUMAN READING MAP
# START HERE for backend startup: create_app builds routes and the lifespan verifies one trusted model.
# The loader is injectable for synthetic tests; real startup checks the bundle and warms up the fictional fixture.
# Requests reuse the loaded bundle. Startup never trains a model or opens the final holdout.

import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from starlette.concurrency import run_in_threadpool

from .api_routes import checked_prediction, register_api_routes
from .input_validation import prepare_evidence, support_checks
from .model_loading import limit_native_threads, load_bundle
from .schemas import AssessmentRequest

LOGGER = logging.getLogger(__name__)


def create_app(loader=load_bundle, *, dev_docs=False):
    """Create API routes and verify one trusted model bundle during startup."""
    @asynccontextmanager
    async def lifespan(app):
        with limit_native_threads():
            try:
                # One verified bundle is shared by all requests in this process.
                bundle = loader()
                if bundle is not None:
                    fixture = Path(__file__).resolve().parents[2] / "data/samples/applicant_a.json"
                    application = AssessmentRequest.model_validate_json(fixture.read_bytes())
                    features, _, _, missing, _ = prepare_evidence(application)
                    unfamiliar, _ = support_checks(features, bundle.support)
                    if missing or unfamiliar:
                        raise ValueError("unsupported readiness fixture")
                    # A real fictional warmup confirms inference before readiness becomes available.
                    await run_in_threadpool(checked_prediction, bundle, features)
                app.state.bundle = bundle
            except Exception:
                LOGGER.warning("Trusted model unavailable at startup")
                app.state.bundle = None
            yield

    app = FastAPI(title="REVIVE educational assessment", lifespan=lifespan,
                  docs_url="/docs" if dev_docs else None, redoc_url=None,
                  swagger_ui_oauth2_redirect_url=None,
                  openapi_url="/openapi.json" if dev_docs else None)

    register_api_routes(app)
    return app


app = create_app(dev_docs=os.environ.get("REVIVE_DEV_DOCS") == "1")
