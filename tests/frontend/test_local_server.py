"""Local server safety and transport checks using synthetic upstream data only."""

import http.client
import json
import os
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

from scripts.serve_frontend import MAX_BODY_BYTES, backend_address, create_server


@contextmanager
def running(server):
    thread = threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True)
    thread.start()
    try:
        yield server
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=2)


def request(server, path, method="GET", body=None, headers=None):
    connection = http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=2)
    try:
        connection.request(method, path, body=body, headers=headers or {})
        response = connection.getresponse()
        return response.status, dict(response.getheaders()), response.read()
    finally:
        connection.close()


@pytest.fixture
def frontend(tmp_path):
    root = tmp_path / "frontend"
    root.mkdir()
    for page in ("index", "assessment", "results", "stability", "explore"):
        (root / f"{page}.html").write_text(f"<!doctype html><title>Synthetic {page}</title>")
    (root / "assets").mkdir()
    (root / "assets" / "app.js").write_text("// Synthetic test asset\n")
    (root / "assets" / "font.ttf").write_bytes(b"synthetic font fixture")
    (root / ".private.html").write_text("private synthetic test sentinel")
    (tmp_path / "PRD.md").write_text("outside-root synthetic test sentinel")
    return root


@pytest.fixture
def upstream():
    calls = []

    class SyntheticBackend(BaseHTTPRequestHandler):
        def log_message(self, *_args):
            pass

        def _send(self, status, content, content_type="application/json"):
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(content)))
            self.end_headers()
            try:
                self.wfile.write(content)
            except (BrokenPipeError, ConnectionResetError):
                pass

        def do_GET(self):
            calls.append((self.command, self.path, b"", dict(self.headers)))
            self._send(200, json.dumps({"fixture": "synthetic", "route": self.path}).encode())

        def do_POST(self):
            body = self.rfile.read(int(self.headers["Content-Length"]))
            calls.append((self.command, self.path, body, dict(self.headers)))
            if body == b"timeout":
                time.sleep(0.2)
            if body == b"redirect":
                self._send(302, b"{}")
            elif body == b"html":
                self._send(200, b"<html>not JSON</html>", "text/html")
            elif body == b"unavailable":
                self._send(503, b'{"error":{"code":"MODEL_UNAVAILABLE"}}')
            elif body == b"mismatch":
                self._send(409, b'{"error":{"code":"EVIDENCE_CONTEXT_CHANGED"}}')
            elif body == b"invalid":
                self._send(422, b'{"detail":[{"type":"synthetic_validation_error"}]}')
            else:
                self._send(200, b'{"fixture":"synthetic-response"}')

    with running(ThreadingHTTPServer(("127.0.0.1", 0), SyntheticBackend)) as server:
        yield server, calls


@pytest.fixture
def local(frontend, upstream):
    server, _calls = upstream
    with running(create_server(frontend, port=0, api_url=f"http://127.0.0.1:{server.server_port}")) as proxy:
        yield proxy


@pytest.mark.parametrize("path", ["/", "/index.html", "/assessment.html", "/results.html", "/stability.html", "/explore.html"])
def test_implemented_pages_and_privacy_headers(local, path):
    status, headers, body = request(local, path)
    assert status == 200 and body.startswith(b"<!doctype html>")
    assert "no-store" in headers["Cache-Control"]
    assert headers["Referrer-Policy"] == "no-referrer"
    assert headers["X-Content-Type-Options"] == "nosniff"
    assert headers["Content-Type"] == "text/html; charset=utf-8"


def test_static_head_and_font(local):
    status, headers, body = request(local, "/assets/app.js", "HEAD")
    assert status == 200 and body == b"" and int(headers["Content-Length"]) > 0
    status, headers, body = request(local, "/assets/font.ttf")
    assert status == 200 and headers["Content-Type"] == "font/ttf"


@pytest.mark.parametrize("path", [
    "/../PRD.md", "/%2e%2e/PRD.md", "/.private.html", "/assets/.hidden.html",
    "/%5c..%5cPRD.md", "/assets/", "/PRD.md", "/missing.html", "/%00index.html",
])
def test_no_traversal_hidden_files_directory_listing_or_repository_exposure(local, path):
    status, _headers, body = request(local, path)
    assert status in {403, 404}
    assert b"sentinel" not in body and b"outside-root" not in body


def test_symlinks_cannot_escape_or_expose_hidden_files(frontend, local):
    outside = frontend.parent / "outside.html"
    outside.write_text("outside-root synthetic test sentinel")
    try:
        (frontend / "escape.html").symlink_to(outside)
        (frontend / "alias.html").symlink_to(frontend / ".private.html")
    except OSError:
        if os.name == "nt":
            pytest.skip("This Windows environment cannot create file symlinks")
        raise
    assert request(local, "/escape.html")[0] == 403
    assert request(local, "/alias.html")[0] == 403


@pytest.mark.parametrize("path", ["/health", "/api/v1/metadata"])
def test_only_existing_get_routes_are_forwarded(local, upstream, path):
    status, headers, body = request(local, path)
    assert status == 200 and json.loads(body)["route"] == path
    assert upstream[1][-1][:3] == ("GET", path, b"")
    assert "no-store" in headers["Cache-Control"]


def test_assessment_bytes_are_preserved_without_forwarding_cookies_or_credentials(local, upstream):
    body = b'{"fictional_test":true,"zero":0,"missing":null}'
    status, _headers, response = request(local, "/api/v1/assess", "POST", body, {
        "Content-Type": "application/json; charset=utf-8",
        "Cookie": "synthetic-cookie=ignore",
        "Authorization": "synthetic-not-a-real-credential",
    })
    assert status == 200 and json.loads(response)["fixture"] == "synthetic-response"
    method, path, forwarded, headers = upstream[1][-1]
    assert (method, path, forwarded) == ("POST", "/api/v1/assess", body)
    assert headers["Content-Type"] == "application/json"
    assert "Cookie" not in headers and "Authorization" not in headers


@pytest.mark.parametrize(("body", "status"), [(b"invalid", 422), (b"unavailable", 503)])
def test_upstream_validation_and_unavailability_are_retained(local, body, status):
    actual, headers, content = request(local, "/api/v1/assess", "POST", body, {"Content-Type": "application/json"})
    assert actual == status and json.loads(content)
    assert "no-store" in headers["Cache-Control"]


@pytest.mark.parametrize(("body", "headers", "status"), [
    (b"{}", {"Content-Type": "text/plain"}, 415),
    (b"{}", {"Content-Type": "application/json", "Content-Encoding": "gzip"}, 415),
    (b"{}", {"Content-Type": "application/json", "Transfer-Encoding": "chunked"}, 400),
    (b"{}", {"Content-Type": "application/json", "Content-Length": "-1"}, 411),
    (b" " * (MAX_BODY_BYTES + 1), {"Content-Type": "application/json"}, 413),
])
def test_invalid_transport_never_reaches_upstream(local, upstream, body, headers, status):
    assert request(local, "/api/v1/assess", "POST", body, headers)[0] == status
    assert upstream[1] == []


@pytest.mark.parametrize(("method", "path"), [
    ("GET", "/api/v1/stability"), ("POST", "/api/v1/stability"),
    ("GET", "/api/v1/alternatives"), ("GET", "/docs"),
    ("GET", "/openapi.json"), ("PUT", "/api/v1/assess"),
    ("OPTIONS", "/api/v1/assess"), ("POST", "/health"), ("HEAD", "/health"),
])
def test_future_routes_and_wrong_methods_are_not_proxied(local, upstream, method, path):
    assert request(local, path, method)[0] in {404, 405}
    assert upstream[1] == []


def test_query_strings_and_nonlocal_host_are_rejected_without_logging(local, upstream, capsys):
    assert request(local, "/api/v1/metadata?synthetic=private")[0] == 400
    assert request(local, "/index.html", headers={"Host": "not-local.example"})[0] == 400
    assert upstream[1] == []
    assert capsys.readouterr().err == ""


def test_backend_connection_error_is_sanitized(frontend):
    unavailable = ThreadingHTTPServer(("127.0.0.1", 0), BaseHTTPRequestHandler)
    port = unavailable.server_port
    unavailable.server_close()
    with running(create_server(frontend, port=0, api_url=f"http://127.0.0.1:{port}")) as server:
        status, _headers, body = request(server, "/health")
    assert status == 502 and json.loads(body)["error"]["code"] == "BACKEND_UNAVAILABLE"
    assert str(port).encode() not in body and b"Traceback" not in body


def test_timeout_and_non_json_or_redirect_responses_are_sanitized(frontend, upstream):
    backend, _calls = upstream
    with running(create_server(frontend, port=0, api_url=f"http://127.0.0.1:{backend.server_port}", timeout=0.05)) as server:
        for body, expected in ((b"timeout", 503), (b"html", 502), (b"redirect", 502)):
            status, _headers, content = request(server, "/api/v1/assess", "POST", body, {"Content-Type": "application/json"})
            assert status == expected and "error" in json.loads(content)


@pytest.mark.parametrize("url", [
    "https://127.0.0.1:8000", "http://example.com:8000", "http://127.0.0.1:8000/path",
    "http://user:secret@localhost:8000", "http://@localhost:8000", "http://127.0.0.1:0",
    "http://127.0.0.1:8000?token=synthetic", "http://127.0.0.1:8000#fragment",
])
def test_backend_origin_is_loopback_only(url):
    with pytest.raises(ValueError):
        backend_address(url)


def test_public_bind_is_rejected(frontend):
    with pytest.raises(ValueError, match="127.0.0.1"):
        create_server(frontend, host="0.0.0.0", port=0)


def test_concurrent_module_connections_survive_an_accept_loop_gap(frontend):
    """Page modules and a worker may connect together before the next accept tick."""
    server = create_server(frontend, port=0)
    barrier = threading.Barrier(20)
    connections = []

    def queue_request(_index):
        connection = http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=2)
        try:
            barrier.wait(timeout=3)
            connection.request("GET", "/assets/app.js", headers={"Connection": "close"})
            return connection, None
        except OSError as error:
            connection.close()
            return None, type(error).__name__

    try:
        # Deliberately queue the small burst before starting serve_forever, avoiding a
        # timing-dependent test of whether an otherwise-fast accept loop gets lucky.
        with ThreadPoolExecutor(max_workers=20) as pool:
            queued = list(pool.map(queue_request, range(20)))
        connections = [connection for connection, _error in queued if connection is not None]
        errors = [error for _connection, error in queued if error is not None]
        assert not errors, f"Static module connections were dropped: {errors}"
        with running(server):
            for connection in connections:
                response = connection.getresponse()
                assert response.status == 200
                assert response.getheader("Content-Type") == "text/javascript; charset=utf-8"
                assert response.read() == b"// Synthetic test asset\n"
    finally:
        for connection in connections:
            connection.close()
        server.server_close()


@pytest.mark.parametrize(("body", "expected"), [
    (b'{"application":{"fictional":true,"dti":0},"request_id":"synthetic-evidence"}', 200),
    (b"invalid", 422), (b"unavailable", 503), (b"mismatch", 409),
])
@pytest.mark.parametrize("path", ["/api/v1/evidence/priority", "/api/v1/alternatives"])
def test_analysis_proxy_preserves_body_context_errors_and_privacy(local, upstream, body, expected, path):
    status, headers, content = request(local, path, "POST", body, {
        "Content-Type": "application/json", "Cookie": "synthetic-cookie=ignore",
        "Authorization": "synthetic-not-a-real-credential",
    })
    assert status == expected and json.loads(content)
    assert "no-store" in headers["Cache-Control"]
    method, forwarded_path, forwarded_body, forwarded_headers = upstream[1][-1]
    assert (method, forwarded_path, forwarded_body) == ("POST", path, body)
    assert "Cookie" not in forwarded_headers and "Authorization" not in forwarded_headers


@pytest.mark.parametrize(("body", "headers", "expected"), [
    (b"{}", {"Content-Type": "text/plain"}, 415),
    (b" " * (MAX_BODY_BYTES + 1), {"Content-Type": "application/json"}, 413),
    (b"{}", {"Content-Type": "application/json", "Transfer-Encoding": "chunked"}, 400),
])
@pytest.mark.parametrize("path", ["/api/v1/evidence/priority", "/api/v1/alternatives"])
def test_analysis_transport_limits_never_reach_upstream(local, upstream, body, headers, expected, path):
    assert request(local, path, "POST", body, headers)[0] == expected
    assert upstream[1] == []


def test_analysis_routes_reject_queries_get_and_unimplemented_routes(local, upstream):
    assert request(local, "/api/v1/evidence/priority?request=synthetic", "POST", b"{}",
                   {"Content-Type": "application/json"})[0] == 400
    assert request(local, "/api/v1/evidence/priority")[0] == 404
    assert request(local, "/api/v1/stability", "POST", b"{}",
                   {"Content-Type": "application/json"})[0] == 405
    assert upstream[1] == []
