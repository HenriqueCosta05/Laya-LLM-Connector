# Acesso remoto via Tailscale — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tornar o portal e o daemon do Laya usáveis de qualquer dispositivo do tailnet do usuário, sem expor nada à internet pública e sem afrouxar nenhuma garantia de segurança existente.

**Architecture:** O WSL Ubuntu passa a ser um nó do tailnet (`tailscaled` como unidade systemd). Os dois serviços continuam escutando só em `127.0.0.1` e o `tailscale serve` faz o ingresso com TLS: `--https=443` para o portal e `--https=8443` para o daemon. Como tudo passa a chegar de loopback, nenhum dos dois pode mais autenticar por IP de origem: o daemon exige bearer de toda requisição (`require_key`) e o portal exige o cabeçalho de identidade que o `serve` injeta.

**Tech Stack:** Python 3.11+ (só stdlib no núcleo), `uv`, pytest, Tailscale ≥ 1.52, shell POSIX (`sh`).

**Spec:** `docs/superpowers/specs/2026-10-26-laya-acesso-remoto-design.md`

## Global Constraints

- `requires-python = ">=3.11"`; o núcleo tem `dependencies = []` — **nada de dependência nova**, só stdlib (`subprocess`, `json`, `shutil`).
- Testes rodam sem modelo, sem rede e sem Tailscale instalado: `uv run pytest`. Nenhum teste pode chamar o binário `tailscale`.
- Mensagens ao usuário em pt-BR; identificadores, chaves de config e rótulos técnicos em inglês.
- `tailscale serve` só aceita backend em `http://127.0.0.1` — os dois serviços **permanecem** em loopback.
- Portas do `serve`: portal `443`, daemon `8443`.
- Postura fail-open: falha de Tailscale nunca impede o uso local.
- `DESIGN.md`, `contracts/*.schema.json`, `packages/` e `apps/web` **não** mudam. `uv run --script bin/laya_contracts.py` deve continuar gerando saída idêntica.
- Comportamento sem Tailscale: com `[portal] tailnet_host = ""` o portal se comporta exatamente como hoje.

## File Structure

| Arquivo | Responsabilidade |
|---|---|
| `src/laya_connector/tailnet.py` | **novo** — visão read-only do nó Tailscale: parsers puros de `tailscale status --json` e `serve status --json`, runner fino do CLI, e `apply()` que grava `tailnet_host` e configura as duas rotas |
| `bin/laya_tailnet.py` | **novo** — wrapper `uv run --script` para `tailnet.apply` |
| `src/laya_connector/config.py` | `require_key`, `portal_tailnet_host`, `portal_allowed_users` |
| `src/laya_connector/daemon.py` | `require_key` no `OriginAuth`; `check_bind` mais restrito |
| `src/laya_connector/client.py` | bearer sempre |
| `src/laya_connector/portal.py` | allowlist de host/origin do tailnet; porteiro de identidade |
| `src/laya_connector/doctor.py` | `auth_mode()` e `tailnet_report()` |
| `laya-connector.toml` | novos padrões |
| `scripts/setup.sh`, `scripts/autostart.sh` | instalar Tailscale, chamar `laya_tailnet.py` |
| `README.md`, `PRODUCT.md` | seção de acesso remoto; sai o aviso de `portproxy` |

`tailnet.py` é um módulo novo em vez de código dentro de `doctor.py` por dois motivos: mantém o shell-out isolado atrás de parsers puros (mesmo padrão de `daemon.parse_default_gateway(route_table: str)`, que é testado offline com texto literal), e `setup`/`autostart`/`doctor` são três consumidores do mesmo conhecimento.

---

### Task 1: Superfície de configuração

**Files:**
- Modify: `src/laya_connector/config.py:17-37` (dataclass), `:60-79` (`_KEYS`), `:80-87` (`_ENV`/`_BOOLS`), `:114-115` (coerção de tupla)
- Modify: `laya-connector.toml`
- Test: `tests/test_config.py`

**Interfaces:**
- Consumes: nada (primeira task)
- Produces: `Config.require_key: bool` (default `True`), `Config.portal_tailnet_host: str` (default `""`), `Config.portal_allowed_users: tuple[str, ...]` (default `()`). Chaves TOML: `[daemon] require_key`, `[portal] tailnet_host`, `[portal] allowed_users`. Env: `LAYA_CONNECTOR_REQUIRE_KEY`.

- [ ] **Step 1: Write the failing tests**

Em `tests/test_config.py`, no fim do arquivo:

```python
def test_require_key_defaults_true_and_overrides(tmp_path):
    assert config.load(tmp_path, env={}).require_key is True
    write(tmp_path / config.LOCAL_FILE, "[daemon]\nrequire_key = false\n")
    assert config.load(tmp_path, env={}).require_key is False
    assert config.load(tmp_path, env={"LAYA_CONNECTOR_REQUIRE_KEY": "1"}).require_key is True


def test_portal_tailnet_keys(tmp_path):
    cfg = config.load(tmp_path, env={})
    assert cfg.portal_tailnet_host == "" and cfg.portal_allowed_users == ()
    write(tmp_path / config.CONFIG_FILE,
          '[portal]\ntailnet_host = "laya.tail-scale.ts.net"\nallowed_users = ["henri@example.com"]\n')
    cfg = config.load(tmp_path, env={})
    assert cfg.portal_tailnet_host == "laya.tail-scale.ts.net"
    assert cfg.portal_allowed_users == ("henri@example.com",)
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `uv run pytest tests/test_config.py -q -k "require_key or tailnet_keys"`
Expected: FAIL — `TypeError: Config.__init__() got an unexpected keyword argument 'require_key'`, ou `AttributeError: 'Config' object has no attribute 'require_key'`.

- [ ] **Step 3: Add the three fields**

Em `src/laya_connector/config.py`, dentro do `@dataclass(frozen=True) class Config`, depois de `trust_wsl_gateway: bool = True`:

```python
    require_key: bool = True
```

e depois de `portal_port: int = 8765`:

```python
    portal_tailnet_host: str = ""
    portal_allowed_users: tuple[str, ...] = ()
```

Em `_KEYS`, depois de `("daemon", "trust_wsl_gateway"): "trust_wsl_gateway",`:

```python
    ("daemon", "require_key"): "require_key",
```

e depois de `("portal", "port"): "portal_port",`:

```python
    ("portal", "tailnet_host"): "portal_tailnet_host",
    ("portal", "allowed_users"): "portal_allowed_users",
```

Em `_ENV`, depois da linha de `LAYA_CONNECTOR_TRUST_WSL_GATEWAY`:

```python
    "LAYA_CONNECTOR_REQUIRE_KEY": "require_key",
```

Em `_BOOLS`, acrescentar `"require_key"`:

```python
_BOOLS = {"log_enabled", "log_store_prompt", "trust_wsl_gateway", "require_key"}
```

- [ ] **Step 4: Generalize the tuple coercion**

Em `config.py`, trocar

```python
    if "trusted_local" in values:
        values["trusted_local"] = tuple(values["trusted_local"])
```

por

```python
    for attr in ("trusted_local", "portal_allowed_users"):
        if attr in values:
            values[attr] = tuple(values[attr])
```

- [ ] **Step 5: Update the versioned defaults**

Em `laya-connector.toml`, na secção `[daemon]`, trocar `host = "0.0.0.0"` por:

```toml
host = "127.0.0.1"       # o tailscale serve só proxia para loopback; ver docs/superpowers/specs/2026-10-26-laya-acesso-remoto-design.md
require_key = true       # autentica por bearer em toda requisição, ignorando o IP de origem
```

e, na secção `[portal]`, depois de `port = 8765`:

```toml
tailnet_host = ""   # ex. "laya.minha-tailnet.ts.net"; vazio = só loopback
allowed_users = []  # valores de Tailscale-User-Login liberados pelo serve
```

- [ ] **Step 6: Run the full config suite**

Run: `uv run pytest tests/test_config.py -q`
Expected: PASS, incluindo `test_repo_defaults_file_parses`, que lê o `laya-connector.toml` editado.

- [ ] **Step 7: Commit**

```bash
git add src/laya_connector/config.py laya-connector.toml tests/test_config.py
git commit -m "feat: config de require_key e do portal no tailnet"
```

---

### Task 2: O daemon deixa de autenticar por posição de rede

**Files:**
- Modify: `src/laya_connector/daemon.py:63-70` (`check_bind`), `:80-84` (`OriginAuth.__init__`), `:121-131` (`main`)
- Test: `tests/test_daemon.py:60-62` (helper `make`), e novos testes no fim

**Interfaces:**
- Consumes: `Config.require_key` (Task 1)
- Produces: `OriginAuth(app, trusted, remote_key, require_key: bool = True)` — com `require_key=True` a lista de confiáveis é ignorada. `check_bind(host, remote_key, require_key: bool = True)`.

- [ ] **Step 1: Keep the legacy tests honest, then write the failing ones**

Em `tests/test_daemon.py`, o helper `make` passa a declarar explicitamente o modo antigo, para que os testes de confiança-por-posição continuem documentando `require_key = false`:

```python
def make(remote_key="k", gateway="172.20.0.1", extra=(), require_key=False):
    nets = daemon.trusted_networks(extra, gateway)
    return lambda app: daemon.OriginAuth(app, nets, remote_key, require_key)
```

E no fim do arquivo, os testes novos:

```python
@pytest.mark.parametrize("ip", ["127.0.0.1", "::1", "::ffff:127.0.0.1", "172.20.0.1", "100.101.102.103"])
def test_require_key_ignores_source_ip(ip):
    # Atrás do tailscale serve toda requisição chega de loopback, então posição de
    # rede não pode mais valer como autenticação.
    assert call(make(require_key=True), ip)[0] == 401
    assert call(make(require_key=True), ip, auth="Bearer wrong")[0] == 401
    assert call(make(require_key=True), ip, auth="Bearer k")[2] is True


def test_require_key_still_answers_health_without_a_key():
    status, body, called = call(make(require_key=True), "127.0.0.1", path="/health")
    assert (status, json.loads(body), called) == (200, {"status": "ok"}, False)


def test_check_bind_with_require_key():
    daemon.check_bind("127.0.0.1", None, False)
    daemon.check_bind("0.0.0.0", "k", True)
    with pytest.raises(daemon.UnsafeBindError):
        daemon.check_bind("0.0.0.0", "k", False)
    with pytest.raises(daemon.UnsafeBindError):
        daemon.check_bind("0.0.0.0", None, True)
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `uv run pytest tests/test_daemon.py -q`
Expected: FAIL — `OriginAuth.__init__() takes 4 positional arguments but 5 were given` e `check_bind() takes 2 positional arguments but 3 were given`.

- [ ] **Step 3: Implement**

Em `src/laya_connector/daemon.py`, trocar o `__init__` de `OriginAuth` por:

```python
class OriginAuth:
    def __init__(self, app, trusted, remote_key: str | None, require_key: bool = True):
        self.app = app
        # Com require_key não há rede confiável: um proxy reverso (tailscale serve) faz
        # toda requisição chegar de loopback, e o IP de origem perde qualquer sentido.
        self.trusted = [] if require_key else list(trusted)
        self.expected = f"Bearer {remote_key}".encode("utf-8") if remote_key else None
```

E trocar `check_bind` por:

```python
def check_bind(host: str, remote_key: str | None, require_key: bool = True) -> None:
    if is_loopback_host(host):
        return
    if not remote_key:
        raise UnsafeBindError(f"refusing to bind {host} without remote_key; run bin/laya_setup.py "
                              "or set daemon.host = \"127.0.0.1\"")
    if not require_key:
        raise UnsafeBindError(f"refusing to bind {host} with require_key = false; a reverse proxy would "
                              "make every caller look local and skip the bearer check")
```

- [ ] **Step 4: Wire it into `main`**

Em `daemon.py`, em `main`, trocar a linha do `check_bind` e a do `app`:

```python
    check_bind(cfg.host, cfg.remote_key, cfg.require_key)
```

```python
    app = OriginAuth(create_app(), trusted_networks(cfg.trusted_local, detect_wsl_gateway(), cfg.trust_wsl_gateway),
                     cfg.remote_key, cfg.require_key)
```

- [ ] **Step 5: Run the daemon suite**

Run: `uv run pytest tests/test_daemon.py -q`
Expected: PASS — os 10 testes antigos (agora explicitamente em `require_key=False`) e os 3 novos.

- [ ] **Step 6: Commit**

```bash
git add src/laya_connector/daemon.py tests/test_daemon.py
git commit -m "feat: require_key autentica o daemon por bearer, sem confiar no IP de origem"
```

---

### Task 3: O cliente manda o bearer sempre

**Files:**
- Modify: `src/laya_connector/client.py:52-56`
- Test: `tests/test_client.py:29` — **substituir** o teste existente, que afirma o contrário

**Interfaces:**
- Consumes: `OriginAuth` com `require_key` (Task 2)
- Produces: `DaemonClient._headers()` anexa `authorization: Bearer <key>` sempre que houver chave, inclusive para URL de loopback. `is_loopback_url` continua exportada (usada por `doctor.py`).

- [ ] **Step 1: Replace the test that asserts the old behaviour**

`tests/test_client.py:29` é `test_key_not_sent_to_loopback_even_if_configured` — ele documenta exatamente o comportamento que esta task inverte. **Apagar** esse teste (e o corpo que o segue) e pôr no lugar:

```python
def test_key_is_sent_even_to_a_loopback_daemon(fake_daemon):
    # Atrás de um proxy reverso o daemon não distingue local de remoto, então o
    # cliente não pode decidir pela URL se manda a chave.
    DaemonClient(fake_daemon.url, remote_key="secret").health()
    assert fake_daemon.requests[-1][2]["authorization"] == "Bearer secret"


def test_no_authorization_header_without_a_key(fake_daemon):
    DaemonClient(fake_daemon.url).health()
    assert "authorization" not in fake_daemon.requests[-1][2]
```

- [ ] **Step 2: Run the tests to verify the new one fails**

Run: `uv run pytest tests/test_client.py -q -k "key_is_sent or without_a_key"`
Expected: `test_key_is_sent_even_to_a_loopback_daemon` FAIL com `KeyError: 'authorization'`; `test_no_authorization_header_without_a_key` PASS.

- [ ] **Step 3: Implement**

Em `src/laya_connector/client.py`, trocar `_headers` por:

```python
    def _headers(self) -> dict[str, str]:
        headers = {"content-type": "application/json"}
        # Sempre, inclusive em loopback: com `require_key` o daemon não confia no IP de
        # origem, e atrás do tailscale serve o IP de origem é sempre 127.0.0.1.
        if self.remote_key:
            headers["authorization"] = f"Bearer {self.remote_key}"
        return headers
```

- [ ] **Step 4: Run the client suite**

Run: `uv run pytest tests/test_client.py -q`
Expected: PASS. `test_predict_posts_json` continua valendo porque constrói `DaemonClient` sem chave.

- [ ] **Step 5: Commit**

```bash
git add src/laya_connector/client.py tests/test_client.py
git commit -m "feat: o cliente manda o bearer mesmo em loopback"
```

---

### Task 4: Porteiro de identidade no portal

**Files:**
- Modify: `src/laya_connector/portal.py:31-41` (constantes), `:83-91` (`make_handler`), `:139-143` (`_host_ok`), `:145-146` e `:189-190` (chamadas)
- Test: `tests/test_portal.py:34-40` (helper `get`), e novos testes no fim

**Interfaces:**
- Consumes: `Config.portal_tailnet_host`, `Config.portal_allowed_users` (Task 1)
- Produces: `portal.IDENTITY_HEADER = "Tailscale-User-Login"`. O handler responde 421 a `Host` fora da allowlist, 403 a `Host` do tailnet sem identidade liberada, e se comporta como antes para `Host` local.

> **Ponto de colaboração:** o predicado `_identity_ok` é a única decisão de design real deste diff (como tratar header ausente, usuário desconhecido, caixa das letras e `allowed_users` vazio). Quem executar esta task deve parar no Step 3 e pedir a implementação ao usuário via `TODO(human)` antes de colar a versão de referência abaixo.

- [ ] **Step 1: Write the failing tests**

Primeiro, dar ao helper `get` de `tests/test_portal.py` a capacidade de mandar cabeçalhos extra (compatível com as chamadas atuais):

```python
def get(port, path, host=None, method="GET", extra=None):
    conn = http.client.HTTPConnection(portal.HOST, port, timeout=5)
    conn.request(method, path, headers={"Host": host or f"localhost:{port}", **(extra or {})})
    resp = conn.getresponse()
    body = resp.read()
    conn.close()
    return resp, body
```

Depois, no fim do arquivo:

```python
TAILNET = "laya.tail-scale.ts.net"


@pytest.fixture
def tailnet_server(tmp_path):
    write_log(tmp_path / ".laya-connector" / "logs", "2026-10.jsonl", sample())
    (tmp_path / "laya-connector.toml").write_text(
        f'[portal]\ntailnet_host = "{TAILNET}"\nallowed_users = ["Henri@Example.com"]\n', encoding="utf-8")
    calls = []
    srv = start(tmp_path, tmp_path / "web",
                daemon=lambda cfg: {"state": "ok", "detail": None, "url": "u"},
                ask=lambda cfg, body: calls.append(body) or {"answers": {}})
    yield srv.server_address[1], calls
    srv.shutdown()
    srv.server_close()


def test_tailnet_host_without_identity_is_refused(tailnet_server):
    # Dispositivo tagged não recebe cabeçalho de identidade do serve.
    port, _ = tailnet_server
    resp, body = get(port, "/api/summary", host=TAILNET)
    assert resp.status == 403 and b"total" not in body
    assert "tagged" in json.loads(body)["error"]


def test_tailnet_host_with_an_allowed_identity_passes(tailnet_server):
    port, _ = tailnet_server
    resp, body = get(port, "/api/summary", host=TAILNET,
                     extra={portal.IDENTITY_HEADER: "henri@example.com"})
    assert resp.status == 200 and json.loads(body)["total"] == 5


def test_tailnet_host_with_an_unknown_identity_is_refused(tailnet_server):
    port, _ = tailnet_server
    resp, body = get(port, "/api/summary", host=TAILNET,
                     extra={portal.IDENTITY_HEADER: "stranger@example.com"})
    assert resp.status == 403 and "allowed_users" in json.loads(body)["error"]


def test_local_host_is_unaffected_by_the_identity_gate(tailnet_server):
    port, _ = tailnet_server
    assert get(port, "/api/summary")[0].status == 200
    assert get(port, "/api/summary", host=f"127.0.0.1:{port}")[0].status == 200
    assert get(port, "/api/summary", host=f"evil.example:{port}")[0].status == 421


def test_ask_from_the_tailnet_needs_identity_before_running_the_model(tailnet_server):
    port, calls = tailnet_server
    raw = json.dumps({"state": "x"}).encode()
    conn = http.client.HTTPConnection(portal.HOST, port, timeout=5)
    conn.request("POST", "/api/ask", body=raw, headers={"Host": TAILNET, "Content-Type": "application/json",
                                                        "Content-Length": str(len(raw))})
    resp = conn.getresponse()
    resp.read()
    conn.close()
    assert resp.status == 403 and calls == []


def test_ask_from_the_tailnet_origin_is_accepted(tailnet_server):
    port, calls = tailnet_server
    raw = json.dumps({"state": "x"}).encode()
    conn = http.client.HTTPConnection(portal.HOST, port, timeout=5)
    conn.request("POST", "/api/ask", body=raw,
                 headers={"Host": TAILNET, "Content-Type": "application/json", "Content-Length": str(len(raw)),
                          "Origin": f"https://{TAILNET}", portal.IDENTITY_HEADER: "henri@example.com"})
    resp = conn.getresponse()
    resp.read()
    conn.close()
    assert resp.status == 200 and calls == [{"state": "x"}]


def test_tailnet_host_is_not_accepted_when_unconfigured(server):
    # Sem [portal] tailnet_host, o nome do tailnet é apenas um Host desconhecido.
    resp, _ = get(server, "/api/summary", host=TAILNET,
                  extra={portal.IDENTITY_HEADER: "henri@example.com"})
    assert resp.status == 421
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `uv run pytest tests/test_portal.py -q`
Expected: FAIL — `AttributeError: module 'laya_connector.portal' has no attribute 'IDENTITY_HEADER'`, e os casos de tailnet devolvendo 421 em vez de 403/200.

- [ ] **Step 3: Request the human contribution for `_identity_ok`**

Inserir em `portal.py` o esqueleto com o `TODO(human)` (um e só um no repo), pedir a implementação ao usuário, e só então seguir. Referência, caso o usuário prefira:

```python
        def _identity_ok(self) -> bool:
            """Requisição entregue pelo `tailscale serve`. O cabeçalho é confiável porque o
            serve remove cópias vindas do cliente e o portal só escuta em loopback."""
            login = self.headers.get(IDENTITY_HEADER, "").strip().lower()
            if login and login in allowed_users:
                return True
            detail = "sem identidade Tailscale (dispositivo tagged?)" if not login \
                else "usuário fora de [portal] allowed_users"
            self._json(HTTPStatus.FORBIDDEN, {"error": f"recusado: {detail}"})
            return False
```

- [ ] **Step 4: Add the constant and widen the allowlists**

Em `portal.py`, depois de `HOST = "127.0.0.1"`:

```python
IDENTITY_HEADER = "Tailscale-User-Login"  # injetado e sanitizado pelo tailscale serve
```

E no topo de `make_handler`, trocar as três linhas de allowlist por:

```python
    local_hosts = {f"{HOST}:{port}", f"localhost:{port}"}
    tailnet_host = cfg.portal_tailnet_host
    allowed_hosts = local_hosts | ({tailnet_host} if tailnet_host else set())
    allowed_origins = {f"http://{host}" for host in local_hosts}
    if tailnet_host:
        allowed_origins.add(f"https://{tailnet_host}")
    allowed_users = frozenset(user.strip().lower() for user in cfg.portal_allowed_users)
```

- [ ] **Step 5: Replace `_host_ok` with `_permitted`**

Em `portal.py`, trocar `_host_ok` por:

```python
        def _permitted(self) -> bool:
            """Host fora da allowlist é DNS rebinding (421). Host local passa como sempre.
            O Host do tailnet só chega pelo serve, e aí a identidade é obrigatória."""
            host = self.headers.get("Host", "")
            if host not in allowed_hosts:
                self._json(HTTPStatus.MISDIRECTED_REQUEST, {"error": "unexpected Host header"})
                return False
            return True if host in local_hosts else self._identity_ok()
```

e colar o `_identity_ok` aprovado no Step 3 logo abaixo. Em `do_GET` e em `do_POST`, trocar

```python
            if not self._host_ok():
```

por

```python
            if not self._permitted():
```

(duas ocorrências: `portal.py:146` e `portal.py:190`).

- [ ] **Step 6: Run the portal suite**

Run: `uv run pytest tests/test_portal.py -q`
Expected: PASS — os testes antigos (que usam `Host` local) e os 7 novos.

- [ ] **Step 7: Run everything, to catch the ripple from Tasks 1-3**

Run: `uv run pytest -q`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add src/laya_connector/portal.py tests/test_portal.py
git commit -m "feat: portal aceita o host do tailnet exigindo identidade do serve"
```

---

### Task 5: Módulo `tailnet` — parsers puros e `apply`

**Files:**
- Create: `src/laya_connector/tailnet.py`
- Create: `bin/laya_tailnet.py`
- Create: `tests/test_tailnet.py`

**Interfaces:**
- Consumes: `config.load`, `config.update_toml_file`, `Config.portal_port`, `Config.port`, `Config.local_path` (Task 1)
- Produces: `tailnet.PORTAL_PORT = 443`, `tailnet.DAEMON_PORT = 8443`, `tailnet.TailnetError`, `tailnet.available() -> bool`, `tailnet.run(*args: str) -> str`, `tailnet.parse_status(raw: str) -> dict` com chaves `logged_in: bool`, `dns_name: str`, `ip: str | None`, `tailnet.parse_serve(raw: str) -> set[int]`, `tailnet.apply(root: Path, runner=run, say=print) -> int`.

- [ ] **Step 1: Write the failing tests**

Criar `tests/test_tailnet.py`:

```python
import json

import pytest

from laya_connector import config, tailnet

STATUS = json.dumps({"BackendState": "Running",
                     "Self": {"DNSName": "laya.tail-scale.ts.net.",
                              "TailscaleIPs": ["100.101.102.103", "fd7a:115c::1"]}})
SERVE_BOTH = json.dumps({"Web": {"laya.tail-scale.ts.net:443": {"Handlers": {}},
                                 "laya.tail-scale.ts.net:8443": {"Handlers": {}}}})


def test_parse_status_reads_name_and_ip():
    assert tailnet.parse_status(STATUS) == {"logged_in": True,
                                            "dns_name": "laya.tail-scale.ts.net",
                                            "ip": "100.101.102.103"}


def test_parse_status_when_not_logged_in():
    out = tailnet.parse_status(json.dumps({"BackendState": "NeedsLogin", "Self": {}}))
    assert out == {"logged_in": False, "dns_name": "", "ip": None}


def test_parse_status_rejects_garbage():
    with pytest.raises(tailnet.TailnetError):
        tailnet.parse_status("not json at all")


def test_parse_serve_collects_https_ports():
    assert tailnet.parse_serve(SERVE_BOTH) == {443, 8443}


def test_parse_serve_tolerates_empty_output():
    assert tailnet.parse_serve("") == set()
    assert tailnet.parse_serve(json.dumps({"TCP": {"443": {"HTTPS": True}}})) == set()


def fake_runner(status=STATUS, serve="", log=None):
    def run(*args):
        if log is not None:
            log.append(args)
        if args[:1] == ("status",):
            return status
        if args[:2] == ("serve", "status"):
            return serve
        return ""
    return run


def test_apply_writes_tailnet_host_then_configures_both_ports(tmp_path):
    log = []
    lines = []
    assert tailnet.apply(tmp_path, runner=fake_runner(log=log), say=lines.append) == 0
    cfg = config.load(tmp_path, env={})
    assert cfg.portal_tailnet_host == "laya.tail-scale.ts.net"
    assert ("serve", "--bg", "--https=443", "http://127.0.0.1:8765") in log
    assert ("serve", "--bg", "--https=8443", "http://127.0.0.1:8000") in log
    # O nome do nó só existe depois do login, então a leitura vem antes da escrita.
    assert log[0] == ("status", "--json")


def test_apply_is_idempotent(tmp_path):
    log = []
    assert tailnet.apply(tmp_path, runner=fake_runner(serve=SERVE_BOTH, log=log), say=lambda m: None) == 0
    assert not [a for a in log if "--bg" in a]


def test_apply_refuses_when_not_logged_in(tmp_path):
    lines = []
    status = json.dumps({"BackendState": "NeedsLogin", "Self": {}})
    assert tailnet.apply(tmp_path, runner=fake_runner(status=status), say=lines.append) == 1
    assert any("tailscale up" in line for line in lines)
    assert config.load(tmp_path, env={}).portal_tailnet_host == ""
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `uv run pytest tests/test_tailnet.py -q`
Expected: FAIL — `ImportError: cannot import name 'tailnet' from 'laya_connector'`.

- [ ] **Step 3: Create the module**

Criar `src/laya_connector/tailnet.py`:

```python
"""Visão read-only do nó Tailscale local: parsers puros sobre a saída JSON do CLI,
um runner fino, e `apply`, que grava o nome do nó e configura as duas rotas do serve.

Os parsers recebem texto para que os testes rodem sem Tailscale instalado — mesmo
padrão de `daemon.parse_default_gateway`.
"""
from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

from . import config as config_mod

TIMEOUT = 5.0
PORTAL_PORT = 443    # https do tailnet -> portal
DAEMON_PORT = 8443   # https do tailnet -> daemon


class TailnetError(RuntimeError):
    pass


def available() -> bool:
    return shutil.which("tailscale") is not None


def run(*args: str) -> str:
    """Stdout de `tailscale <args>`; TailnetError em qualquer falha."""
    try:
        done = subprocess.run(["tailscale", *args], capture_output=True, text=True,
                              timeout=TIMEOUT, check=False)
    except (OSError, subprocess.SubprocessError) as exc:
        raise TailnetError(str(exc)) from exc
    if done.returncode != 0:
        detail = (done.stderr or done.stdout).strip()[:200]
        raise TailnetError(detail or f"`tailscale {args[0]}` falhou ({done.returncode})")
    return done.stdout


def parse_status(raw: str) -> dict:
    """De `tailscale status --json`: se o nó está logado, seu nome MagicDNS e seu IP."""
    try:
        data = json.loads(raw)
    except ValueError as exc:
        raise TailnetError(f"status JSON inválido: {exc}") from exc
    node = data.get("Self") or {}
    ips = node.get("TailscaleIPs") or []
    return {"logged_in": data.get("BackendState") == "Running",
            "dns_name": (node.get("DNSName") or "").rstrip("."),
            "ip": ips[0] if ips else None}


def parse_serve(raw: str) -> set[int]:
    """Portas HTTPS já configuradas, lidas das chaves `host:porta` de `Web`."""
    if not raw.strip():
        return set()
    try:
        data = json.loads(raw)
    except ValueError as exc:
        raise TailnetError(f"serve JSON inválido: {exc}") from exc
    ports = set()
    for key in (data.get("Web") or {}):
        _, _, port = str(key).rpartition(":")
        if port.isdigit():
            ports.add(int(port))
    return ports


def apply(root: Path, runner=run, say=print) -> int:
    """Grava `[portal] tailnet_host` a partir do nó vivo e configura as duas rotas.
    A leitura vem antes da escrita: o nome do tailnet não existe antes do login."""
    cfg = config_mod.load(root)
    status = parse_status(runner("status", "--json"))
    if not status["logged_in"]:
        say("[!!] tailnet: nó não logado — rode uma vez `sudo tailscale up --hostname=laya`")
        return 1
    dns_name = status["dns_name"]
    if not dns_name:
        say("[!!] tailnet: o nó não tem nome MagicDNS; habilite MagicDNS e HTTPS no tailnet")
        return 1
    if cfg.portal_tailnet_host != dns_name:
        config_mod.update_toml_file(cfg.local_path, "portal", "tailnet_host", dns_name)
        say(f"[ok] tailnet: [portal] tailnet_host = {dns_name}")
    configured = parse_serve(runner("serve", "status", "--json"))
    for public, local in ((PORTAL_PORT, cfg.portal_port), (DAEMON_PORT, cfg.port)):
        if public in configured:
            say(f"[ok] serve: https {public} já configurado")
            continue
        runner("serve", "--bg", f"--https={public}", f"http://127.0.0.1:{local}")
        say(f"[ok] serve: https {public} -> 127.0.0.1:{local}")
    return 0
```

- [ ] **Step 4: Create the CLI wrapper**

Criar `bin/laya_tailnet.py`:

```python
# /// script
# requires-python = ">=3.11"
# dependencies = []
# ///
"""Grava o nome do nó em [portal] tailnet_host e configura as rotas do tailscale serve."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))

from laya_connector import tailnet  # noqa: E402

if __name__ == "__main__":
    sys.exit(tailnet.apply(ROOT))
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `uv run pytest tests/test_tailnet.py -q`
Expected: PASS (9 testes).

- [ ] **Step 6: Confirm `parse_serve` against real CLI output**

`parse_serve` foi escrito contra o formato documentado do `ipn.ServeConfig` (`Web` indexado por `host:porta`), e os testes usam um fixture literal — não há como validar isso offline. Depois de instalar o Tailscale (Task 7), rodar:

Run: `tailscale serve status --json`
Expected: um objeto com a chave `Web`, cujas chaves terminam em `:443` e `:8443`. Se o formato diferir, ajustar `parse_serve` **e** o fixture `SERVE_BOTH` juntos, e rodar `uv run pytest tests/test_tailnet.py -q` de novo.

- [ ] **Step 7: Commit**

```bash
git add src/laya_connector/tailnet.py bin/laya_tailnet.py tests/test_tailnet.py
git commit -m "feat: modulo tailnet com parsers do CLI e apply das rotas do serve"
```

---

### Task 6: O doctor relata tailnet, serve e modo de autenticação

**Files:**
- Modify: `src/laya_connector/doctor.py:7-11` (imports), `:37-38` (linha de auth), e novas funções
- Test: `tests/test_doctor.py`

**Interfaces:**
- Consumes: `tailnet.parse_status`, `tailnet.parse_serve`, `tailnet.run`, `tailnet.available`, `tailnet.PORTAL_PORT`, `tailnet.DAEMON_PORT` (Task 5); `Config.require_key`, `Config.portal_tailnet_host`, `Config.portal_allowed_users` (Task 1)
- Produces: `doctor.auth_mode(cfg: Config) -> str`, `doctor.tailnet_report(cfg, ok, bad, runner=tailnet.run, present=tailnet.available) -> None`.

> `tailnet_report` só age quando `cfg.portal_tailnet_host` está preenchido. É isso que mantém os testes herméticos: o `laya-connector.toml` do repo tem `tailnet_host = ""`, então nenhum teste existente de `run_checks` chama o binário `tailscale`.

- [ ] **Step 1: Write the failing tests**

No fim de `tests/test_doctor.py`:

```python
def collect():
    msgs = []
    return msgs, (lambda n, d: msgs.append(("ok", n, d))), (lambda n, d: msgs.append(("bad", n, d)))


def test_auth_mode_mentions_require_key(make_cfg):
    from laya_connector import doctor
    assert "bearer" in doctor.auth_mode(make_cfg(require_key=True, remote_key="k"))
    assert "NO remote_key" in doctor.auth_mode(make_cfg(require_key=True, remote_key=None))
    assert doctor.auth_mode(make_cfg(require_key=False, remote_key=None)) == "local (no key)"


def test_tailnet_report_is_silent_without_tailnet_host(make_cfg):
    from laya_connector import doctor
    msgs, ok, bad = collect()
    called = []
    doctor.tailnet_report(make_cfg(), ok, bad,
                          runner=lambda *a: called.append(a) or "", present=lambda: True)
    assert msgs == [] and called == []


def test_tailnet_report_flags_a_missing_serve_port(make_cfg):
    from laya_connector import doctor
    from tests.test_tailnet import STATUS
    import json as _json
    cfg = make_cfg(portal_tailnet_host="laya.tail-scale.ts.net", portal_allowed_users=("a@b.com",))
    msgs, ok, bad = collect()
    serve = _json.dumps({"Web": {"laya.tail-scale.ts.net:443": {}}})
    doctor.tailnet_report(cfg, ok, bad,
                          runner=lambda *a: STATUS if a[0] == "status" else serve, present=lambda: True)
    assert ("ok", "tailnet", "laya.tail-scale.ts.net (100.101.102.103)") in msgs
    assert any(kind == "bad" and name == "serve" and "8443" in detail for kind, name, detail in msgs)


def test_tailnet_report_flags_an_empty_allowed_users(make_cfg):
    from laya_connector import doctor
    from tests.test_tailnet import STATUS, SERVE_BOTH
    cfg = make_cfg(portal_tailnet_host="laya.tail-scale.ts.net", portal_allowed_users=())
    msgs, ok, bad = collect()
    doctor.tailnet_report(cfg, ok, bad,
                          runner=lambda *a: STATUS if a[0] == "status" else SERVE_BOTH, present=lambda: True)
    assert any(kind == "bad" and name == "portal" and "allowed_users" in detail for kind, name, detail in msgs)


def test_tailnet_report_wants_tailscale_installed(make_cfg):
    from laya_connector import doctor
    cfg = make_cfg(portal_tailnet_host="laya.tail-scale.ts.net")
    msgs, ok, bad = collect()
    doctor.tailnet_report(cfg, ok, bad, runner=lambda *a: "", present=lambda: False)
    assert msgs[0][0] == "bad" and "tailscale" in msgs[0][2]
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `uv run pytest tests/test_doctor.py -q`
Expected: FAIL — `AttributeError: module 'laya_connector.doctor' has no attribute 'auth_mode'`.

- [ ] **Step 3: Implement the two functions**

Em `src/laya_connector/doctor.py`, acrescentar ao bloco de imports:

```python
from . import tailnet
```

e, antes de `run_checks`:

```python
def auth_mode(cfg: Config) -> str:
    if cfg.require_key:
        return "bearer required (require_key)" if cfg.remote_key else "require_key set but NO remote_key"
    return "local (no key)" if is_loopback_url(cfg.daemon_url) else (
        "remote with key" if cfg.remote_key else "remote WITHOUT key")


def tailnet_report(cfg: Config, ok, bad, runner=tailnet.run, present=tailnet.available) -> None:
    """Relata o nó e as rotas do serve. Silencioso quando o portal remoto não está
    configurado, para que nada aqui dependa de ter Tailscale na máquina."""
    if not cfg.portal_tailnet_host:
        return
    if not present():
        bad("tailnet", f"[portal] tailnet_host = {cfg.portal_tailnet_host} mas o tailscale não está instalado")
        return
    try:
        status = tailnet.parse_status(runner("status", "--json"))
    except tailnet.TailnetError as exc:
        bad("tailnet", str(exc))
        return
    if not status["logged_in"]:
        bad("tailnet", "nó não logado — rode `sudo tailscale up --hostname=laya`")
        return
    ok("tailnet", f"{status['dns_name']} ({status['ip']})")
    try:
        ports = tailnet.parse_serve(runner("serve", "status", "--json"))
    except tailnet.TailnetError as exc:
        bad("serve", str(exc))
        return
    missing = {tailnet.PORTAL_PORT, tailnet.DAEMON_PORT} - ports
    if missing:
        bad("serve", f"falta https {sorted(missing)} — rode `uv run --script bin/laya_tailnet.py`")
    else:
        ok("serve", f"https {tailnet.PORTAL_PORT} -> portal {cfg.portal_port}, "
                    f"https {tailnet.DAEMON_PORT} -> daemon {cfg.port}")
    if not cfg.portal_allowed_users:
        bad("portal", "tailnet_host definido com [portal] allowed_users vazio: o portal remoto recusa todos")
```

- [ ] **Step 4: Wire both into `run_checks`**

Em `doctor.py`, dentro de `run_checks`, trocar as duas linhas

```python
    mode = "local (no key)" if is_loopback_url(cfg.daemon_url) else ("remote with key" if cfg.remote_key else "remote WITHOUT key")
    ok("auth", f"{cfg.daemon_url} -> {mode}")
```

por

```python
    ok("auth", f"{cfg.daemon_url} -> {auth_mode(cfg)}")
    tailnet_report(cfg, ok, bad)
```

- [ ] **Step 5: Run the doctor suite**

Run: `uv run pytest tests/test_doctor.py -q`
Expected: PASS — os 5 testes antigos e os 5 novos. `test_doctor_all_ok` continua verde porque o `laya-connector.toml` do repo tem `tailnet_host = ""`.

- [ ] **Step 6: Commit**

```bash
git add src/laya_connector/doctor.py tests/test_doctor.py
git commit -m "feat: doctor relata no do tailnet, rotas do serve e modo de auth"
```

---

### Task 7: Setup e autostart

**Files:**
- Modify: `scripts/setup.sh:9-15` (parsing de argumentos) e o fim do arquivo
- Modify: `scripts/autostart.sh:22-27`

**Interfaces:**
- Consumes: `bin/laya_tailnet.py` (Task 5), `bin/laya_doctor.py`
- Produces: `sh scripts/setup.sh --tailnet` instala o Tailscale, garante `tailscaled` ativo, exige o login uma vez e então aplica as rotas. `autostart.sh` reaplica de forma idempotente sem poder derrubar o uso local.

- [ ] **Step 1: Add the `--tailnet` flag**

Em `scripts/setup.sh`, trocar o bloco de argumentos por:

```sh
start=1
tailnet=0
for arg in "$@"; do
  case "$arg" in
    --no-start) start=0 ;;
    --tailnet) tailnet=1 ;;
    *) echo "unknown option: $arg" >&2; exit 2 ;;
  esac
done
```

e atualizar a linha de uso no cabeçalho:

```sh
# Usage: sh scripts/setup.sh [--no-start] [--tailnet]
```

- [ ] **Step 2: Add the Tailscale block**

No fim de `scripts/setup.sh`, depois do bloco `if [ "$start" -eq 1 ]`:

```sh
# Acesso remoto: o WSL vira um nó do tailnet e o serve faz o ingresso com TLS.
# Ver docs/superpowers/specs/2026-10-26-laya-acesso-remoto-design.md
if [ "$tailnet" -eq 1 ]; then
  if ! command -v tailscale >/dev/null 2>&1; then
    echo "tailscale não encontrado, instalando (https://tailscale.com/install.sh)"
    curl -fsSL https://tailscale.com/install.sh | sh
  fi
  if command -v systemctl >/dev/null 2>&1 && ! systemctl is-active --quiet tailscaled; then
    sudo systemctl enable --now tailscaled
  fi
  # O nome do tailnet só existe depois do login, que exige o navegador uma vez.
  if ! uv run --script bin/laya_tailnet.py; then
    echo "next: sudo tailscale up --hostname=laya && sh scripts/setup.sh --tailnet"
    exit 1
  fi
  uv run --script bin/laya_doctor.py
fi
```

- [ ] **Step 3: Verify the script still parses**

Run: `sh -n scripts/setup.sh && sh scripts/setup.sh --bogus; echo "exit=$?"`
Expected: `sh -n` silencioso; a opção inválida imprime `unknown option: --bogus` e `exit=2`.

- [ ] **Step 4: Make autostart reapply the routes, fail-open**

Em `scripts/autostart.sh`, entre o bloco do `pnpm build` e a linha que sobe o portal, inserir:

```sh
# Quando há Tailscale, reaplica as rotas do serve (que persistem por --bg, então o
# caminho normal é só conferir). Falha aqui não pode impedir o uso local.
if command -v tailscale >/dev/null 2>&1; then
  uv run --script bin/laya_tailnet.py >>"$log" 2>&1 || echo "tailnet apply falhou; seguindo local" >>"$log"
fi
```

- [ ] **Step 5: Verify autostart parses**

Run: `sh -n scripts/autostart.sh`
Expected: sem saída.

- [ ] **Step 6: Commit**

```bash
git add scripts/setup.sh scripts/autostart.sh
git commit -m "feat: setup --tailnet instala o tailscale e aplica as rotas do serve"
```

---

### Task 8: Documentação

**Files:**
- Modify: `README.md` — o aviso de `portproxy`, a seção "Portal local", e uma seção nova
- Modify: `PRODUCT.md` — "Operating Context" e "Capabilities and Constraints"

**Interfaces:**
- Consumes: todo o comportamento das Tasks 1-7
- Produces: nada que código consuma

- [ ] **Step 1: Remove the obsolete warning**

Em `README.md`, apagar o bloco de citação que começa com `> **Atenção (WSL):**` e fala de `netsh portproxy` e `trust_wsl_gateway`. Com `require_key = true` por padrão, o IP de origem não autentica nada, então o aviso não descreve mais um risco real.

- [ ] **Step 2: Correct the portal's loopback claim**

Em `README.md`, na seção "Portal local", trocar a frase

```
O portal escuta **só em `127.0.0.1`** (porta em `[portal] port`), recusa `Host` desconhecido (proteção contra DNS rebinding) e não envia CORS.
```

por

```
O portal escuta **só em `127.0.0.1`** (porta em `[portal] port`), recusa `Host` desconhecido (proteção contra DNS rebinding) e não envia CORS. Isso continua valendo com o acesso remoto: quem traz o tráfego de fora é o `tailscale serve`, que proxia para o loopback — veja "Acesso remoto".
```

- [ ] **Step 3: Add the remote-access section**

Em `README.md`, depois da seção "Portal local", acrescentar:

````markdown
## Acesso remoto (Tailscale)

Os dois serviços continuam em `127.0.0.1`; quem atende o tailnet é o `tailscale serve`, que termina TLS com certificado do próprio Tailscale e injeta a identidade de quem chamou. Nada vai para a internet pública (sem Funnel).

```bash
sh scripts/setup.sh --tailnet        # instala o tailscale, sobe tailscaled, aplica as rotas
sudo tailscale up --hostname=laya    # uma vez, abre o navegador para o login
sh scripts/setup.sh --tailnet        # agora grava [portal] tailnet_host e configura o serve
```

Isso deixa `https://laya.<tailnet>.ts.net` apontando para o portal e `:8443` para o daemon.

**Portal:** liste em `[portal] allowed_users` os logins que podem entrar e abra a URL em qualquer dispositivo do tailnet:

```toml
[portal]
allowed_users = ["voce@exemplo.com"]
```

Um `Host` do tailnet sem identidade liberada recebe 403. Dispositivos *tagged* **não** recebem cabeçalho de identidade do `serve`, então navegue de dispositivos de usuário, não tagged.

**Daemon (Claude Code em outra máquina):** aponte o `laya-connector.local.toml` de lá para o nó e repita a mesma `remote_key`:

```toml
[daemon]
url = "https://laya.<tailnet>.ts.net:8443"
```

Toda requisição ao daemon exige `Authorization: Bearer <remote_key>`, inclusive as locais: com `[daemon] require_key = true` (o padrão) o daemon não confia em IP de origem, porque atrás de um proxy reverso toda chamada chega de loopback. `trusted_local` e `trust_wsl_gateway` só têm efeito com `require_key = false`.

`uv run --script bin/laya_doctor.py` relata o nó, as duas rotas e o modo de autenticação.
````

- [ ] **Step 4: Update PRODUCT.md**

Em `PRODUCT.md`, em "Operating Context", acrescentar ao fim da lista:

```markdown
- Acesso remoto opcional: o WSL é um nó do tailnet e o `tailscale serve` publica `https://laya.<tailnet>.ts.net` (portal) e `:8443` (daemon). Os serviços seguem em `127.0.0.1`; a autenticação é bearer no daemon e `Tailscale-User-Login` no portal.
```

Em "Capabilities and Constraints", trocar a frase `Nada escuta fora do loopback.` por:

```markdown
Nada escuta fora do loopback: quando há acesso remoto, é o `tailscale serve` que atende o tailnet e proxia para `127.0.0.1`.
```

- [ ] **Step 5: Check the docs against the code**

Run: `uv run pytest -q && uv run --script bin/laya_contracts.py --check 2>/dev/null || uv run --script bin/laya_contracts.py`
Expected: testes PASS; os contratos gerados não mudam (`git status` limpo em `packages/`).

- [ ] **Step 6: Commit**

```bash
git add README.md PRODUCT.md
git commit -m "docs: acesso remoto via tailscale e fim do aviso de portproxy"
```

---

## Verificação final (depois da Task 8)

- [ ] `uv run pytest -q` — tudo verde, sem Tailscale envolvido
- [ ] `uv run --script bin/laya_daemon.py stop && uv run --script bin/laya_daemon.py start` — o daemon sobe com `host = "127.0.0.1"` e `require_key = true`
- [ ] `uv run --script bin/laya_doctor.py` — `[ok] auth ... bearer required`, `[ok] daemon`, `[ok] latency`
- [ ] Prompt no Claude Code do Windows ainda recebe a linha `[laya]` (prova que o hook manda a chave)
- [ ] `https://laya.<tailnet>.ts.net` abre o portal no celular; `/perguntas` responde
- [ ] Remover o login de `[portal] allowed_users`, recarregar o portal: 403
