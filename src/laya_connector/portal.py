"""Local portal: the JSON API from contracts/*.schema.json plus the built web app, on 127.0.0.1 only.

The answers carry prompt excerpts (masked, but still the user's text), so the server never listens
beyond loopback and checks the Host header: a page on another origin cannot read the API (no CORS
headers), and a DNS-rebinding page that resolves to 127.0.0.1 still sends its own host name.

The one POST (/api/ask) changes no state but does run the model, so it also refuses cross-site
requests: it demands application/json (which a foreign page cannot send without a CORS preflight,
and preflights get no CORS answer) and an Origin, when present, that is the portal's own.
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import mimetypes
import re
import threading
import webbrowser
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from . import ask as ask_mod
from . import config as config_mod
from . import metrics
from .client import DaemonClient, DaemonError

HOST = "127.0.0.1"
WEB_DIST = Path("apps/web/dist/client")
DAEMON_TIMEOUT = 1.5
# A 50 000-character state can grow to ~300 KB once JSON-escaped; anything far past that is not a question.
MAX_BODY_BYTES = 1024 * 1024
_ANSWERED = object()  # _read_json already sent the error; a body of JSON null is still a body
# Emotion injects <style> tags at runtime, hence 'unsafe-inline' for styles only. Scripts stay strict:
# the router's inline hydration scripts are allowed by hash (see inline_script_hashes).
CSP = ("default-src 'self'; script-src 'self'{hashes}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
       "connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
_INLINE_SCRIPT = re.compile(rb"<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>", re.S)


def inline_script_hashes(html: bytes) -> list[str]:
    """CSP source expressions for every inline <script> in `html`."""
    return [f"'sha256-{base64.b64encode(hashlib.sha256(body).digest()).decode()}'"
            for body in _INLINE_SCRIPT.findall(html) if body.strip()]


def csp(html: bytes | None = None) -> str:
    hashes = inline_script_hashes(html) if html else []
    return CSP.format(hashes="".join(f" {h}" for h in hashes))


class SummaryCache:
    """Recomputes the summary only when the shadow logs change (the web app polls it)."""

    def __init__(self, root: Path):
        self.root = root
        self.log_dir = config_mod.load(root).log_dir
        self._lock = threading.Lock()
        self._signature: tuple | None = None
        self._summary: dict | None = None

    def get(self) -> dict:
        signature = metrics.log_signature(self.log_dir)
        with self._lock:
            if self._summary is None or signature != self._signature:
                self._summary = metrics.snapshot(self.root)
                self._signature = signature
            return self._summary


def daemon_status(cfg: config_mod.Config, client: DaemonClient | None = None) -> dict:
    client = client or DaemonClient(cfg.daemon_url, cfg.remote_key, timeout=DAEMON_TIMEOUT)
    try:
        client.health()
    except DaemonError as exc:
        return {"state": exc.kind, "detail": exc.detail, "url": cfg.daemon_url}
    return {"state": "ok", "detail": None, "url": cfg.daemon_url}


def make_handler(root: Path, port: int, web_dir: Path, summary: SummaryCache | None = None,
                 daemon=daemon_status, ask=ask_mod.ask) -> type[BaseHTTPRequestHandler]:
    cfg = config_mod.load(root)
    summary = summary or SummaryCache(root)
    allowed_hosts = {f"{HOST}:{port}", f"localhost:{port}"}
    allowed_origins = {f"http://{host}" for host in allowed_hosts}
    web_root = web_dir.resolve()
    routes = {"/api/summary": summary.get, "/api/daemon": lambda: daemon(cfg),
              "/api/question-sets": lambda: ask_mod.question_sets(root)}

    class Handler(BaseHTTPRequestHandler):
        server_version = "laya-portal"
        sys_version = ""

        def log_message(self, format, *args):  # noqa: A002 - stdlib signature
            pass  # request lines would leak nothing useful and spam the autostart log

        def _send(self, status: int, body: bytes, content_type: str, cache: str = "no-store",
                  policy: str | None = None) -> None:
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", cache)
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header("Content-Security-Policy", policy or csp())
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(body)

        def _json(self, status: int, payload: dict | list) -> None:
            self._send(status, json.dumps(payload, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8")

        def _file(self, path: Path) -> None:
            kind = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
            if kind.startswith("text/") or kind in ("application/javascript", "application/json"):
                kind += "; charset=utf-8"
            body = path.read_bytes()
            # Hashed build assets never change under the same name; index.html must always be fresh.
            cache = "public, max-age=31536000, immutable" if "/assets/" in path.as_posix() else "no-cache"
            self._send(HTTPStatus.OK, body, kind, cache, csp(body) if kind.startswith("text/html") else None)

        def _static(self, url_path: str) -> None:
            if not (web_root / "index.html").is_file():
                self._send(HTTPStatus.SERVICE_UNAVAILABLE,
                           b"web build missing: run `pnpm install && pnpm build` in the repository root\n",
                           "text/plain; charset=utf-8")
                return
            target = (web_root / url_path.lstrip("/")).resolve()
            if target.is_relative_to(web_root) and target.is_file():
                self._file(target)
            elif "." in url_path.rsplit("/", 1)[-1]:
                self._send(HTTPStatus.NOT_FOUND, b"not found\n", "text/plain; charset=utf-8")
            else:
                self._file(web_root / "index.html")  # client-side route

        def _host_ok(self) -> bool:
            if self.headers.get("Host", "") in allowed_hosts:
                return True
            self._json(HTTPStatus.MISDIRECTED_REQUEST, {"error": "unexpected Host header"})
            return False

        def do_GET(self) -> None:  # noqa: N802 - stdlib name
            if not self._host_ok():
                return
            path = urlsplit(self.path).path
            if path.startswith("/api/"):
                route = routes.get(path)
                if route is None:
                    self._json(HTTPStatus.NOT_FOUND, {"error": f"no route {path}"})
                    return
                try:
                    self._json(HTTPStatus.OK, route())
                except (OSError, ValueError) as exc:
                    self._json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": str(exc)})
                return
            self._static(path)

        do_HEAD = do_GET

        def _read_json(self):
            """The request body as JSON, or _ANSWERED once the error has been sent."""
            origin = self.headers.get("Origin")
            if origin is not None and origin not in allowed_origins:
                self._json(HTTPStatus.FORBIDDEN, {"error": "cross-origin request refused"})
                return _ANSWERED
            kind = self.headers.get("Content-Type", "").split(";", 1)[0].strip().lower()
            if kind != "application/json":
                self._json(HTTPStatus.UNSUPPORTED_MEDIA_TYPE, {"error": "send application/json"})
                return _ANSWERED
            try:
                length = int(self.headers.get("Content-Length", ""))
            except ValueError:
                length = -1
            if length < 0:  # rfile.read(-1) would block until the client hangs up
                self._json(HTTPStatus.LENGTH_REQUIRED, {"error": "Content-Length required"})
                return _ANSWERED
            if length > MAX_BODY_BYTES:
                self._json(HTTPStatus.REQUEST_ENTITY_TOO_LARGE, {"error": f"body over {MAX_BODY_BYTES} bytes"})
                return _ANSWERED
            try:
                return json.loads(self.rfile.read(length).decode("utf-8"))
            except (UnicodeDecodeError, ValueError) as exc:
                self._json(HTTPStatus.BAD_REQUEST, {"error": f"invalid JSON: {exc}"})
                return _ANSWERED

        def do_POST(self) -> None:  # noqa: N802 - stdlib name
            if not self._host_ok():
                return
            if urlsplit(self.path).path != "/api/ask":
                self._not_allowed()
                return
            body = self._read_json()
            if body is _ANSWERED:
                return
            try:
                self._json(HTTPStatus.OK, ask(cfg, body))
            except ask_mod.AskError as exc:
                self._json(exc.status, {"error": str(exc)})

        def _not_allowed(self) -> None:
            self._json(HTTPStatus.METHOD_NOT_ALLOWED, {"error": "only POST /api/ask writes"})

        do_PUT = do_PATCH = do_DELETE = _not_allowed

    return Handler


def serve(root: Path, port: int | None = None, web_dir: Path | None = None) -> ThreadingHTTPServer:
    cfg = config_mod.load(root)
    port = cfg.portal_port if port is None else port
    handler = make_handler(root, port, web_dir or root / WEB_DIST)
    return ThreadingHTTPServer((HOST, port), handler)


def main(root: Path, argv: list[str], say=print) -> int:
    parser = argparse.ArgumentParser(prog="laya_portal", description="Serve the local portal on 127.0.0.1.")
    parser.add_argument("--port", type=int, help="default: [portal] port in laya-connector.toml")
    parser.add_argument("--web-dir", type=Path, help=f"built web app (default: {WEB_DIST})")
    parser.add_argument("--open", action="store_true", help="open the portal in the default browser")
    args = parser.parse_args(argv)
    try:
        server = serve(root, args.port, args.web_dir)
    except OSError as exc:
        say(f"[!!] portal: {exc}")
        return 1
    url = f"http://localhost:{server.server_address[1]}/"
    say(f"[ok] portal: {url}")
    if args.open:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0
