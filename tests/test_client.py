import pytest

from laya_connector.client import DaemonClient, DaemonError, is_loopback_url


@pytest.mark.parametrize("url,expected", [
    ("http://127.0.0.1:8000", True), ("http://localhost:8000", True), ("http://[::1]:8000", True),
    ("http://192.168.1.5:8000", False), ("http://laya.example.com", False),
])
def test_is_loopback_url(url, expected):
    assert is_loopback_url(url) is expected


def test_predict_posts_json(fake_daemon):
    fake_daemon.responder = lambda m, p, b: (200, {"answers": {}, "echo": b})
    out = DaemonClient(fake_daemon.url).predict({"state": "x", "questions": {}})
    assert out["echo"] == {"state": "x", "questions": {}}
    method, path, headers, _ = fake_daemon.requests[0]
    assert (method, path) == ("POST", "/v1/systemone") and "authorization" not in headers


def test_batch_and_health_paths(fake_daemon):
    client = DaemonClient(fake_daemon.url)
    client.predict_batch({"states": []})
    client.health()
    assert [(r[0], r[1]) for r in fake_daemon.requests] == [("POST", "/v1/systemone/batch"), ("GET", "/health")]


def test_key_is_sent_even_to_a_loopback_daemon(fake_daemon):
    # Atrás de um proxy reverso o daemon não distingue local de remoto, então o
    # cliente não pode decidir pela URL se manda a chave.
    DaemonClient(fake_daemon.url, remote_key="secret").health()
    assert fake_daemon.requests[-1][2]["authorization"] == "Bearer secret"


def test_no_authorization_header_without_a_key(fake_daemon):
    DaemonClient(fake_daemon.url).health()
    assert "authorization" not in fake_daemon.requests[-1][2]


def test_key_sent_to_non_loopback(monkeypatch):
    client = DaemonClient("http://10.1.2.3:8000", remote_key="secret")
    assert client._headers()["authorization"] == "Bearer secret"


def test_401_is_auth_error(fake_daemon):
    fake_daemon.responder = lambda m, p, b: (401, {"detail": "no"})
    with pytest.raises(DaemonError) as err:
        DaemonClient(fake_daemon.url).health()
    assert err.value.kind == "auth"


def test_500_is_http_error(fake_daemon):
    fake_daemon.responder = lambda m, p, b: (500, {"detail": "boom"})
    with pytest.raises(DaemonError) as err:
        DaemonClient(fake_daemon.url).predict({})
    assert err.value.kind == "http" and "500" in err.value.detail


def test_timeout(fake_daemon):
    fake_daemon.delay = 1.0
    with pytest.raises(DaemonError) as err:
        DaemonClient(fake_daemon.url, timeout=0.2).health()
    assert err.value.kind == "timeout"


def test_connection_refused():
    with pytest.raises(DaemonError) as err:
        DaemonClient("http://127.0.0.1:9", timeout=1).health()
    assert err.value.kind in ("unavailable", "timeout")


def test_invalid_json_body_is_http_error(fake_daemon):
    fake_daemon.responder = lambda m, p, b: (200, b"not json")
    with pytest.raises(DaemonError) as err:
        DaemonClient(fake_daemon.url).health()
    assert err.value.kind == "http"


def test_non_utf8_body_is_http_error(fake_daemon):
    fake_daemon.responder = lambda m, p, b: (200, b"\xff\xfe\x00\x81")
    with pytest.raises(DaemonError) as err:
        DaemonClient(fake_daemon.url).health()
    assert err.value.kind == "http"


def test_truncated_body_is_unavailable(fake_daemon):
    fake_daemon.responder = lambda m, p, b: (200, fake_daemon.Truncated(b'{"status":', 100))
    with pytest.raises(DaemonError) as err:
        DaemonClient(fake_daemon.url).health()
    assert err.value.kind == "unavailable"


def test_connection_dropped_before_response_is_unavailable(fake_daemon):
    fake_daemon.responder = lambda m, p, b: (200, fake_daemon.DROP)
    with pytest.raises(DaemonError) as err:
        DaemonClient(fake_daemon.url).health()
    assert err.value.kind == "unavailable"


def test_500_with_truncated_error_body_is_still_http_error(fake_daemon):
    fake_daemon.responder = lambda m, p, b: (500, fake_daemon.Truncated(b'{"detail":', 100))
    with pytest.raises(DaemonError) as err:
        DaemonClient(fake_daemon.url).predict({})
    assert err.value.kind == "http" and "500" in err.value.detail


def test_ignores_proxy_environment(fake_daemon, monkeypatch):
    for var in ("HTTP_PROXY", "http_proxy", "ALL_PROXY", "all_proxy"):
        monkeypatch.setenv(var, "http://127.0.0.1:9")
    monkeypatch.delenv("NO_PROXY", raising=False)
    monkeypatch.delenv("no_proxy", raising=False)
    assert DaemonClient(fake_daemon.url).health() == {"status": "ok"}


def test_redirect_is_refused_and_not_followed(fake_daemon):
    fake_daemon.responder = lambda m, p, b: (302, {"detail": "moved"})
    with pytest.raises(DaemonError) as err:
        DaemonClient(fake_daemon.url).health()
    assert err.value.kind == "http" and "302" in err.value.detail
    assert len(fake_daemon.requests) == 1
