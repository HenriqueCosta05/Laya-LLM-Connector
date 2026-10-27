import http.client
import json
import threading

import pytest

from laya_connector import portal
from tests.test_metrics import KEY, sample, write_log


def start(root, web, **kwargs):
    """Bind first so the handler knows the real port its Host check must accept."""
    srv = portal.ThreadingHTTPServer((portal.HOST, 0), portal.BaseHTTPRequestHandler)
    srv.RequestHandlerClass = portal.make_handler(root, srv.server_address[1], web, **kwargs)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


@pytest.fixture
def server(tmp_path):
    write_log(tmp_path / ".laya-connector" / "logs", "2026-10.jsonl", sample())
    web = tmp_path / "web"
    (web / "assets" / "js").mkdir(parents=True)
    (web / "index.html").write_text("<!doctype html><div id=app></div><script>boot()</script>"
                                    '<script type="module" src="/assets/js/main.1a2b.js"></script>', encoding="utf-8")
    (web / "assets" / "js" / "main.1a2b.js").write_text("console.log(1)", encoding="utf-8")
    (tmp_path / "secret.txt").write_text("outside the web root", encoding="utf-8")
    srv = start(tmp_path, web, daemon=lambda cfg: {"state": "ok", "detail": None, "url": "u"})
    yield srv.server_address[1]
    srv.shutdown()
    srv.server_close()


def get(port, path, host=None, method="GET"):
    conn = http.client.HTTPConnection(portal.HOST, port, timeout=5)
    conn.request(method, path, headers={"Host": host or f"localhost:{port}"})
    resp = conn.getresponse()
    body = resp.read()
    conn.close()
    return resp, body


def test_summary_is_json_without_raw_secrets(server):
    resp, body = get(server, "/api/summary")
    assert resp.status == 200 and resp.getheader("Content-Type").startswith("application/json")
    assert resp.getheader("Cache-Control") == "no-store"
    data = json.loads(body)
    assert data["total"] == 5 and KEY.encode() not in body


def test_daemon_route(server):
    resp, body = get(server, "/api/daemon", host=f"127.0.0.1:{server}")
    assert resp.status == 200 and json.loads(body)["state"] == "ok"


def test_foreign_host_is_refused(server):
    # A DNS-rebinding page reaches 127.0.0.1 but still sends its own host name.
    resp, body = get(server, "/api/summary", host=f"evil.example:{server}")
    assert resp.status == 421 and b"total" not in body


def test_no_cors_and_strict_headers(server):
    resp, _ = get(server, "/api/summary")
    assert resp.getheader("Access-Control-Allow-Origin") is None
    assert resp.getheader("X-Content-Type-Options") == "nosniff"
    assert "frame-ancestors 'none'" in resp.getheader("Content-Security-Policy")


def test_writes_other_than_ask_are_rejected(server):
    resp, body = get(server, "/api/summary", method="DELETE")
    assert resp.status == 405 and "error" in json.loads(body)


def test_unknown_api_route_is_json_404(server):
    resp, body = get(server, "/api/nope")
    assert resp.status == 404 and "error" in json.loads(body)


def test_static_assets_spa_fallback_and_traversal(server):
    resp, body = get(server, "/assets/js/main.1a2b.js")
    assert resp.status == 200 and "immutable" in resp.getheader("Cache-Control")
    resp, body = get(server, "/latencia")
    assert resp.status == 200 and b"id=app" in body and resp.getheader("Cache-Control") == "no-cache"
    resp, body = get(server, "/missing.js")
    assert resp.status == 404
    resp, body = get(server, "/../secret.txt")
    assert b"outside" not in body


def test_missing_build_says_how_to_build(tmp_path):
    srv = start(tmp_path, tmp_path / "nowhere")
    try:
        resp, body = get(srv.server_address[1], "/")
        assert resp.status == 503 and b"pnpm build" in body
    finally:
        srv.shutdown()
        srv.server_close()


def test_summary_cache_recomputes_only_on_log_change(tmp_path, monkeypatch):
    logs = tmp_path / ".laya-connector" / "logs"
    write_log(logs, "2026-10.jsonl", sample()[:2])
    calls = []
    real = portal.metrics.snapshot
    monkeypatch.setattr(portal.metrics, "snapshot", lambda root: calls.append(1) or real(root))
    cache = portal.SummaryCache(tmp_path)
    assert cache.get()["total"] == 2 and cache.get()["total"] == 2
    assert len(calls) == 1
    write_log(logs, "2026-10.jsonl", sample())
    assert cache.get()["total"] == 5 and len(calls) == 2


def test_index_allows_only_its_own_inline_scripts(server):
    resp, _ = get(server, "/")
    policy = resp.getheader("Content-Security-Policy")
    assert portal.inline_script_hashes(b"<script>boot()</script>")[0] in policy
    assert "'unsafe-inline'" not in policy.split("script-src")[1].split(";")[0]
    resp, _ = get(server, "/api/summary")
    assert "sha256" not in resp.getheader("Content-Security-Policy")


@pytest.fixture
def ask_server(tmp_path):
    calls = []

    def fake_ask(cfg, body):
        calls.append(body)
        if body == {"fail": True}:
            raise portal.ask_mod.AskError(422, "questions: missing")
        return {"answers": {}, "echo": body}

    srv = start(tmp_path, tmp_path / "web", ask=fake_ask)
    yield srv.server_address[1], calls
    srv.shutdown()
    srv.server_close()


def post(port, path, body, headers=None):
    conn = http.client.HTTPConnection(portal.HOST, port, timeout=5)
    raw = body if isinstance(body, bytes) else json.dumps(body).encode()
    conn.request("POST", path, body=raw, headers={"Host": f"localhost:{port}", "Content-Type": "application/json",
                                                   "Content-Length": str(len(raw)), **(headers or {})})
    resp = conn.getresponse()
    data = resp.read()
    conn.close()
    return resp, data


def test_ask_from_the_portal_origin(ask_server):
    port, calls = ask_server
    resp, body = post(port, "/api/ask", {"state": "x"}, {"Origin": f"http://localhost:{port}"})
    assert resp.status == 200 and json.loads(body)["echo"] == {"state": "x"}
    assert calls == [{"state": "x"}]


def test_ask_without_origin_is_a_local_process(ask_server):
    port, calls = ask_server
    resp, _ = post(port, "/api/ask", {"state": "x"})
    assert resp.status == 200 and len(calls) == 1


def test_ask_refuses_foreign_origin(ask_server):
    # A page on any site can POST to 127.0.0.1 with the right Host; its Origin gives it away.
    port, calls = ask_server
    resp, _ = post(port, "/api/ask", {"state": "x"}, {"Origin": "https://evil.example"})
    assert resp.status == 403 and calls == []


def test_ask_refuses_simple_content_types(ask_server):
    # text/plain is what a cross-site form or no-preflight fetch can send.
    port, calls = ask_server
    resp, _ = post(port, "/api/ask", {"state": "x"}, {"Content-Type": "text/plain"})
    assert resp.status == 415 and calls == []


def test_ask_rejects_bad_json_and_oversized_bodies(ask_server):
    port, calls = ask_server
    resp, body = post(port, "/api/ask", b"{not json")
    assert resp.status == 400 and "invalid JSON" in json.loads(body)["error"]
    resp, _ = post(port, "/api/ask", b"x", {"Content-Length": str(portal.MAX_BODY_BYTES + 1)})
    assert resp.status == 413 and calls == []


def test_ask_json_null_still_gets_an_answer(ask_server):
    port, calls = ask_server
    resp, _ = post(port, "/api/ask", b"null")
    assert resp.status == 200 and calls == [None]


def test_ask_errors_keep_their_status(ask_server):
    port, _ = ask_server
    resp, body = post(port, "/api/ask", {"fail": True})
    assert resp.status == 422 and json.loads(body) == {"error": "questions: missing"}


def test_post_elsewhere_is_405_and_get_ask_is_404(ask_server):
    port, calls = ask_server
    resp, _ = post(port, "/api/summary", {})
    assert resp.status == 405
    resp, _ = get(port, "/api/ask")
    assert resp.status == 404 and calls == []


def test_question_sets_route(tmp_path):
    schemas = tmp_path / "schemas"
    schemas.mkdir()
    (schemas / "demo.json").write_text(json.dumps({
        "name": "demo", "version": 1, "description": "d", "state_key": "text",
        "questions": {"ok": {"type": "noul", "instructions": "ok?"}}}), encoding="utf-8")
    srv = start(tmp_path, tmp_path / "web")
    try:
        resp, body = get(srv.server_address[1], "/api/question-sets")
        sets = json.loads(body)
        assert resp.status == 200 and [s["name"] for s in sets] == ["demo"]
        assert sets[0]["thresholds"] == {"ok": 0.5}
    finally:
        srv.shutdown()
        srv.server_close()


def test_ask_requires_a_numeric_non_negative_content_length(ask_server):
    port, calls = ask_server
    resp, _ = post(port, "/api/ask", b"{}", {"Content-Length": "abc"})
    assert resp.status == 411
    # A negative length must not reach rfile.read(-1), which would wait for the client to hang up.
    resp, _ = post(port, "/api/ask", b"{}", {"Content-Length": "-1"})
    assert resp.status == 411 and calls == []


def test_route_failure_is_a_json_500(tmp_path):
    def broken(cfg):
        raise OSError("disk gone")

    srv = start(tmp_path, tmp_path / "web", daemon=broken)
    try:
        resp, body = get(srv.server_address[1], "/api/daemon")
        assert resp.status == 500 and json.loads(body) == {"error": "disk gone"}
    finally:
        srv.shutdown()
        srv.server_close()
