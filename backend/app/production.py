"""Same-origin production shell; the trusted API and model loader stay unchanged."""

import os
from collections.abc import Callable
from pathlib import Path

from fastapi import HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from starlette.datastructures import MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from .inference import load_bundle
from .main import create_app

FRONTEND = Path(__file__).resolve().parents[2] / "frontend"
HTML_PAGES = (
    "index.html", "assessment.html", "results.html", "stability.html",
    "explore.html", "report.html",
)
# Deliberately enumerated: adding a file to the repository does not publish it.
FRONTEND_ASSETS = frozenset({
    "css/tokens.css", "css/styles.css", "css/print.css",
    "fonts/InstrumentSans.ttf", "fonts/InstrumentSerif.ttf",
    "fonts/InstrumentSerif-Italic.ttf",
    "js/alternatives-api.js", "js/alternatives-view.js", "js/alternatives.js",
    "js/api.js", "js/assessment.js", "js/contract.js", "js/evidence-api.js",
    "js/evidence-view.js", "js/evidence.js", "js/navigation.js", "js/overview.js",
    "js/report-state.js", "js/report-view.js", "js/report.js", "js/results-view.js",
    "js/results.js", "js/stability-model.js", "js/stability-view.js", "js/stability.js",
    "js/ui.js", "js/workspace-worker.js", "js/workspace.js",
})
MEDIA_TYPES = {
    ".html": "text/html", ".css": "text/css", ".js": "text/javascript",
    ".svg": "image/svg+xml", ".ttf": "font/ttf",
}
CSP = "; ".join((
    "default-src 'none'", "script-src 'self'", "style-src 'self'",
    "font-src 'self'", "img-src 'self'", "connect-src 'self'", "worker-src 'self'",
    "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'", "object-src 'none'",
))


class ProductionHeaders:
    """Wrap even unhandled API error responses without logging request contents."""

    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def secure_send(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                headers["Content-Security-Policy"] = CSP
                headers["X-Content-Type-Options"] = "nosniff"
                headers["Referrer-Policy"] = "no-referrer"
                headers["X-Frame-Options"] = "DENY"
                headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
                path = scope["path"]
                cache = "no-store"
                if message["status"] == 200 and path.removeprefix("/assets/") in FRONTEND_ASSETS:
                    if path.startswith("/assets/fonts/"):
                        cache = "public, max-age=3600"
                    elif path != "/assets/js/workspace-worker.js":
                        cache = "no-cache"
                headers["Cache-Control"] = cache
            await send(message)

        await self.app(scope, receive, secure_send)


def private_bundle_loader(private_dir: Path | str | None = None) -> Callable:
    """Read only an explicit runtime mount; all byte/runtime checks remain original."""
    configured = private_dir if private_dir is not None else os.environ.get("REVIVE_PRIVATE_DIR")

    def load_private_bundle():
        if not configured or not Path(configured).is_absolute():
            raise ValueError("An absolute private bundle directory is required")
        directory = Path(configured).resolve()
        return load_bundle(run=directory, audit=directory / "data_audit.json")

    return load_private_bundle


def public_file(root: Path, relative: str, *, within: Path) -> FileResponse:
    """Re-resolve each known path so a symlink cannot escape the public root."""
    try:
        path = (root / relative).resolve(strict=True)
        if (not root.is_relative_to(within) or not path.is_relative_to(root)
                or path != root / relative or not path.is_file()):
            raise HTTPException(status_code=404, detail="Not Found")
    except (OSError, RuntimeError):
        raise HTTPException(status_code=404, detail="Not Found") from None
    return FileResponse(path, media_type=MEDIA_TYPES[Path(relative).suffix])


def create_production_app(*, loader: Callable | None = None,
                          private_dir: Path | str | None = None,
                          frontend_root: Path | None = None) -> ProductionHeaders:
    """Uvicorn factory. Keyword injection is for isolated tests, never URL input."""
    app = create_app(loader=loader if loader is not None else private_bundle_loader(private_dir),
                     dev_docs=False)
    frontend = (frontend_root if frontend_root is not None else FRONTEND).resolve()
    assets = (frontend / "assets").resolve()

    @app.get("/readyz", include_in_schema=False)
    def ready():
        available = app.state.bundle is not None
        return JSONResponse({"status": "ready" if available else "unavailable"},
                            status_code=200 if available else 503)

    def page_endpoint(name: str):
        async def serve_page():
            return public_file(frontend, name, within=frontend)
        return serve_page

    # Exact routes avoid rewriting unknown API routes or serving repository files.
    for name in HTML_PAGES:
        app.add_api_route(f"/{name}", page_endpoint(name), methods=["GET", "HEAD"],
                          include_in_schema=False)
    app.add_api_route("/", page_endpoint("index.html"), methods=["GET", "HEAD"],
                      include_in_schema=False)

    @app.api_route("/assets/{asset_path:path}", methods=["GET", "HEAD"], include_in_schema=False)
    async def asset(request: Request, asset_path: str):
        # The router decodes URL escapes before this exact allowlist comparison.
        if asset_path not in FRONTEND_ASSETS or request.url.path != f"/assets/{asset_path}":
            raise HTTPException(status_code=404, detail="Not Found")
        return public_file(assets, asset_path, within=frontend)

    return ProductionHeaders(app)
