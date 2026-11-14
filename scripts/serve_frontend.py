"""Serve the S4-S6 frontend and approved S3/S6 routes on loopback only.

Run from any directory with ``python scripts/serve_frontend.py``. This is a
local educational development helper, not a public deployment server.
"""

import argparse
import http.client
import json
import socket
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

MAX_BODY_BYTES = 64 * 1024
MAX_RESPONSE_BYTES = 1024 * 1024
DEFAULT_TIMEOUT = 10.0
STATIC_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
}
GET_ROUTES = frozenset({"/health", "/api/v1/metadata"})
ASSESS_ROUTE = "/api/v1/assess"
POST_ROUTES = frozenset({ASSESS_ROUTE, "/api/v1/evidence/priority", "/api/v1/alternatives"})


def backend_address(api_url: str) -> tuple[str, int]:
    """Accept a loopback HTTP origin, without credentials or extra URL parts."""
    try:
        parsed = urlsplit(api_url)
        port = parsed.port if parsed.port is not None else 80
        valid = (
            parsed.scheme == "http"
            and parsed.hostname in {"127.0.0.1", "localhost", "::1"}
            and parsed.username is None
            and parsed.password is None
            and parsed.path in {"", "/"}
            and not parsed.query
            and not parsed.fragment
            and 1 <= port <= 65535
        )
    except ValueError:
        valid = False
    if not valid:
        raise ValueError("--api-url must be a loopback HTTP origin with no credentials or path")
    return parsed.hostname, port


def create_server(
    frontend_root: Path | None = None,
    *,
    host: str = "127.0.0.1",
    port: int = 8080,
    api_url: str = "http://127.0.0.1:8000",
    timeout: float = DEFAULT_TIMEOUT,
) -> ThreadingHTTPServer:
    """Create an unstarted server; a root override supports isolated tests."""
    if host != "127.0.0.1":
        raise ValueError("The local frontend server binds only to 127.0.0.1")
    if not 0 <= port <= 65535 or not 0 < timeout <= 60:
        raise ValueError("Invalid server port or timeout")
    root = (frontend_root or Path(__file__).resolve().parents[1] / "frontend").resolve()
    if not root.is_dir():
        raise ValueError("The frontend directory does not exist")
    upstream_host, upstream_port = backend_address(api_url)

    class LocalServer(ThreadingHTTPServer):
        # Page and worker module fetches can arrive together between accept ticks.
        # Python 3.13's default backlog of five drops these small connection bursts.
        request_queue_size = 64

        def get_request(self):
            connection, address = super().get_request()
            connection.settimeout(timeout)
            return connection, address

    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, _format, *_args):
            # Never log request URLs, query strings, applicant bodies or headers.
            pass

        def _respond(self, status: int, body: bytes, content_type="application/json"):
            self.close_connection = True
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store, max-age=0")
            self.send_header("Pragma", "no-cache")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header("X-Frame-Options", "DENY")
            self.send_header("Connection", "close")
            self.end_headers()
            if self.command != "HEAD":
                try:
                    self.wfile.write(body)
                except (BrokenPipeError, ConnectionResetError):
                    pass

        def _error(self, status: int, code: str, message: str):
            self._respond(status, json.dumps({"error": {"code": code, "message": message}}).encode())

        def send_error(self, code, message=None, explain=None):
            # Base handler errors must not reflect the request target or headers.
            self._error(code, "REQUEST_REJECTED", "The local server rejected this request.")

        def _request_path(self) -> str | None:
            try:
                hosts = self.headers.get_all("Host", [])
                target = urlsplit(self.path)
                host_header = urlsplit("//" + hosts[0]) if len(hosts) == 1 else None
                if (
                    host_header is None
                    or host_header.hostname not in {"127.0.0.1", "localhost"}
                    or host_header.username is not None
                    or host_header.password is not None
                    or host_header.port not in {None, self.server.server_port}
                    or host_header.path
                    or host_header.query
                    or host_header.fragment
                    or target.scheme
                    or target.netloc
                    or target.fragment
                ):
                    self._error(400, "INVALID_REQUEST", "Use the local frontend origin.")
                    return None
                path = unquote(target.path, encoding="utf-8", errors="strict")
            except (ValueError, UnicodeError):
                self._error(400, "INVALID_REQUEST", "The request path is invalid.")
                return None
            if (
                not path.startswith("/")
                or "\\" in path
                or any(ord(character) < 32 for character in path)
                or any(part.startswith(".") for part in path.split("/") if part)
            ):
                self._error(403, "PATH_FORBIDDEN", "This path is not available.")
                return None
            if (path in GET_ROUTES or path.startswith("/api/")) and target.query:
                self._error(400, "INVALID_REQUEST", "API query parameters are not supported.")
                return None
            return path

        def _proxy(self, path: str, body: bytes | None = None):
            connection = http.client.HTTPConnection(upstream_host, upstream_port, timeout=timeout)
            try:
                headers = {"Accept": "application/json", "Connection": "close"}
                if body is not None:
                    headers["Content-Type"] = "application/json"
                connection.request(self.command, path, body=body, headers=headers)
                response = connection.getresponse()
                content = response.read(MAX_RESPONSE_BYTES + 1)
                if (
                    len(content) > MAX_RESPONSE_BYTES
                    or response.getheader("Content-Type", "").split(";", 1)[0].strip().lower()
                    != "application/json"
                    or 300 <= response.status < 400
                ):
                    self._error(502, "INVALID_BACKEND_RESPONSE", "The local backend returned an unusable response.")
                    return
                self._respond(response.status, content)
            except (TimeoutError, socket.timeout):
                self._error(503, "BACKEND_TIMEOUT", "The local FastAPI backend timed out. Please retry.")
            except (OSError, http.client.HTTPException):
                self._error(502, "BACKEND_UNAVAILABLE", "The local FastAPI backend is unavailable. Start it and retry.")
            finally:
                connection.close()

        def _get(self):
            path = self._request_path()
            if path is None:
                return
            if path in GET_ROUTES:
                if self.command == "HEAD":
                    self._error(405, "METHOD_NOT_ALLOWED", "Use GET for this API route.")
                else:
                    self._proxy(path)
                return
            if path.startswith("/api/"):
                self._error(404, "ROUTE_NOT_FOUND", "This API route is not available in the current slice.")
                return
            try:
                candidate = (root / ("index.html" if path == "/" else path.lstrip("/"))).resolve()
            except (OSError, RuntimeError):
                self._error(403, "PATH_FORBIDDEN", "This path is not available.")
                return
            if not candidate.is_relative_to(root) or any(
                part.startswith(".") for part in candidate.relative_to(root).parts
            ):
                self._error(403, "PATH_FORBIDDEN", "This path is not available.")
                return
            content_type = STATIC_TYPES.get(candidate.suffix.lower())
            if not content_type or not candidate.is_file():
                self._error(404, "FILE_NOT_FOUND", "This frontend file is not available.")
                return
            try:
                content = candidate.read_bytes()
            except OSError:
                self._error(404, "FILE_NOT_FOUND", "This frontend file is not available.")
                return
            self._respond(200, content, content_type)

        do_GET = _get
        do_HEAD = _get

        def do_POST(self):
            path = self._request_path()
            if path is None:
                return
            if path not in POST_ROUTES:
                self._error(405, "METHOD_NOT_ALLOWED", "Only implemented assessment, evidence and alternatives routes accept POST.")
                return
            if self.headers.get("Transfer-Encoding"):
                self._error(400, "INVALID_REQUEST", "Transfer encoding is not supported.")
                return
            lengths = self.headers.get_all("Content-Length", [])
            if len(lengths) != 1 or not lengths[0].isascii() or not lengths[0].isdecimal():
                self._error(411, "CONTENT_LENGTH_REQUIRED", "Provide one valid Content-Length header.")
                return
            if len(lengths[0]) > 10:
                self._error(413, "PAYLOAD_TOO_LARGE", "Assessment JSON must not exceed 64 KB.")
                return
            size = int(lengths[0])
            if size > MAX_BODY_BYTES:
                self._error(413, "PAYLOAD_TOO_LARGE", "Assessment JSON must not exceed 64 KB.")
                return
            if self.headers.get("Content-Type", "").split(";", 1)[0].strip().lower() != "application/json":
                self._error(415, "JSON_REQUIRED", "Use application/json for assessment requests.")
                return
            if self.headers.get("Content-Encoding", "identity").lower() != "identity":
                self._error(415, "ENCODING_UNSUPPORTED", "Encoded request bodies are not supported.")
                return
            try:
                body = self.rfile.read(size)
            except (TimeoutError, socket.timeout):
                self._error(408, "REQUEST_TIMEOUT", "The request body was not received in time.")
                return
            if len(body) != size:
                self._error(400, "INCOMPLETE_REQUEST", "The request body is incomplete.")
                return
            self._proxy(path, body)

        def _unsupported(self):
            self._error(405, "METHOD_NOT_ALLOWED", "This method is not available.")

        do_OPTIONS = _unsupported
        do_PUT = _unsupported
        do_PATCH = _unsupported
        do_DELETE = _unsupported
        do_TRACE = _unsupported
        do_CONNECT = _unsupported

    return LocalServer((host, port), Handler)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="127.0.0.1", help="Loopback bind address (127.0.0.1 only)")
    parser.add_argument("--port", default=8080, type=int)
    parser.add_argument("--api-url", default="http://127.0.0.1:8000", help="Local FastAPI HTTP origin")
    args = parser.parse_args()
    try:
        server = create_server(host=args.host, port=args.port, api_url=args.api_url)
    except (ValueError, OSError) as error:
        parser.error(str(error))
    print(f"REVIVE local frontend: http://127.0.0.1:{server.server_port} (Ctrl+C to stop)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
