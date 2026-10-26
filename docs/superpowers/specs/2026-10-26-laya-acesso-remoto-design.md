# Acesso remoto ao Laya Connector via Tailscale — Design

- **Data:** 2026-10-26
- **Status:** aprovado em brainstorming, aguardando revisão da spec
- **Base:** este repositório em `dae5a1f`, Tailscale >= 1.52 (CLI de `serve` atual)
- **Decisão de abordagem:** C — o WSL vira um nó do tailnet e **os dois serviços** (portal e daemon) ficam atrás de `tailscale serve`

## 1. Objetivo

Usar o portal e o daemon do Laya de qualquer dispositivo do usuário (celular, tablet, outro notebook), com paridade total de função: as duas telas do portal, incluindo **Perguntas** (`POST /api/ask`, que roda o modelo), e o daemon para o hook e o MCP de um Claude Code rodando em outra máquina.

Os dispositivos entram numa malha privada (Tailscale/WireGuard). Nada fica exposto à internet pública: sem Funnel, sem túnel público, sem porta aberta no roteador.

### Fora de escopo
Tailscale Funnel ou qualquer URL pública; multiusuário real (contas, papéis, sessões); acesso de dispositivos sem cliente Tailscale; expor o Laya na LAN por `netsh portproxy`; TLS próprio ou `mkcert`; mudanças nas telas, nos `contracts/*.schema.json` ou no `DESIGN.md`.

## 2. Ponto de partida verificado

Levantado nesta máquina antes do design, não suposto:

| Fato | Evidência |
|---|---|
| `systemd` roda como PID 1 no WSL Ubuntu | `/etc/wsl.conf` tem `[boot] systemd=true`; `systemctl is-system-running` devolve `running` |
| `/dev/net/tun` existe | kernel `6.18.54.1-microsoft-standard-WSL2` |
| `tailscale serve` injeta identidade verificada | `Tailscale-User-Login`, `Tailscale-User-Name`; remove cópias vindas do cliente |
| `serve` só aceita backend em loopback | doc: *"only `http://127.0.0.1` is supported for proxies"* |
| `--https=<porta>` aceita qualquer porta; `--bg` sobrevive a reboot e a `tailscale up` | doc do CLI de `serve` |
| O hook global do Windows roda **dentro** do WSL | `settings.json` chama `wsl.exe -d Ubuntu --exec ... bin/laya_hook.py --global`, e `ROOT` é fixo no repo (`bin/laya_hook.py:12`) |

A última linha é o que torna a mudança de autenticação barata: hook e MCP já carregam o `remote_key` de `.laya-connector/secrets.toml` e já falam com `127.0.0.1:8000` de dentro do WSL. Eles nunca passaram pelo gateway do WSL — `trust_wsl_gateway` é vestigial nesta topologia.

## 3. Arquitetura

```
 Dispositivos do tailnet                    Máquina atual (Windows + WSL Ubuntu)
+----------------------+                   +------------------------------------------+
| celular / notebook   |                   | nó do tailnet "laya" (dentro do WSL)     |
|  navegador ----------+--WireGuard------->| tailscaled (unidade systemd)             |
|                      |                   |  +- :443  --> 127.0.0.1:8765  portal     |
| outro Claude Code    |                   |  |          + Tailscale-User-Login       |
|  hook + MCP ---------+--WireGuard------->|  +- :8443 --> 127.0.0.1:8000  daemon     |
+----------------------+   Bearer key      |             OriginAuth (require_key)     |
                                           |                                          |
                                           | Claude Code no Windows                   |
                                           |  hook/MCP via wsl.exe --> 127.0.0.1:8000 |
                                           +------------------------------------------+
```

Comandos de ingresso, idempotentes e persistentes:

```bash
tailscale serve --bg --https=443  http://127.0.0.1:8765   # portal
tailscale serve --bg --https=8443 http://127.0.0.1:8000   # daemon
```

**Duas portas, não `--set-path`.** O `DaemonClient` monta caminhos absolutos (`/v1/systemone`, `/v1/systemone/batch`, `/health` em `client.py:81-88`) e `--set-path` segue a semântica de prefixo do `ServeMux` do Go. Separar por porta mantém os caminhos intactos e dispensa reescrita de URL no cliente.

**Os dois serviços passam a escutar só em loopback.** O portal já escuta (`portal.py:31`); o daemon muda de `0.0.0.0` para `127.0.0.1`. Isso não é cosmético: é a condição que torna confiáveis os cabeçalhos de identidade, porque nada fora da máquina consegue falsificá-los.

## 4. Autenticação

### 4.1 O problema que a abordagem C cria

Com o `serve` na frente, **toda** requisição chega de `127.0.0.1`. `trusted_networks()` (`daemon.py:46-51`) inclui `127.0.0.0/8`, então o `OriginAuth` trataria qualquer dispositivo do tailnet como local e **dispensaria o `remote_key`**. É a mesma classe de falha que o README já documenta para `netsh portproxy`. Deixar as ACLs do Tailscale como única barreira não é aceitável: uma configuração de ACL errada passaria a valer como ausência de autenticação.

### 4.2 Decisão: o daemon deixa de autenticar por posição de rede

| Mudança | Arquivo |
|---|---|
| `[daemon] require_key`, padrão `true`: `OriginAuth` exige bearer válido de **qualquer** origem | `daemon.py` (`OriginAuth.__init__`/`__call__`) |
| `_headers()` anexa o bearer sempre, não só quando a URL não é loopback | `client.py:52-56` |
| `trusted_local` e `trust_wsl_gateway` viram no-op quando `require_key = true` | `daemon.py:46` |
| `check_bind()` passa a recusar bind fora de loopback também quando `require_key = false` | `daemon.py:67` |

A comparação já é feita com `hmac.compare_digest` (`daemon.py:84`); nada muda aí.

Ganho colateral: depois disso existe **um** mecanismo de autenticação no sistema inteiro. Hoje "confiança por posição" está codificada em três lugares (`trusted_local`, `trust_wsl_gateway`, `is_loopback_url`) e exige uma caixa de aviso no README para explicar quando falha. O aviso sai junto.

Raio de impacto nesta máquina: hook e MCP já têm a chave carregada e passam a mandá-la. `bin/laya_portal.py` e `bin/laya_doctor.py` usam o mesmo `DaemonClient` e herdam o comportamento.

### 4.3 Autorização do portal

O portal também não pode usar IP de origem. O cabeçalho `Host` separa os dois caminhos, exatamente onde `_host_ok()` (`portal.py:139`) já olha:

| `Host` | Significado | Regra |
|---|---|---|
| `localhost:8765` ou `127.0.0.1:8765` | navegador local direto | idêntico ao de hoje |
| `laya.<tailnet>.ts.net` | chegou pelo `serve` | exige `Tailscale-User-Login` em `allowed_users`; 403 caso contrário |

Vale para `GET` e `POST`, antes do roteamento, para que `/api/ask` nunca rode o modelo para um chamador não autorizado.

A proteção contra DNS rebinding **continua**: `allowed_hosts` passa de conjunto fixo a allowlist explícita que inclui `tailnet_host`. `allowed_origins` (`portal.py:88`) ganha `https://<tailnet_host>`, preservando a recusa de `POST` cross-site.

Confiar nesses cabeçalhos se apoia em dois fatos verificados: o `serve` remove cópias enviadas pelo cliente, e o portal escuta só em loopback. É a prática recomendada pela própria doc do Tailscale.

**Limitação a documentar:** cabeçalhos de identidade **não** são preenchidos para dispositivos *tagged*. Os dispositivos de onde se navega precisam ser de usuário, não tagged. Um dispositivo tagged recebe 403 e o `doctor` deve dizer por quê.

### 4.4 Configuração nova

```toml
[daemon]
host = "127.0.0.1"    # era "0.0.0.0"
require_key = true    # autentica por bearer, ignorando o IP de origem

[portal]
port = 8765
tailnet_host = ""     # ex. "laya.minha-tailnet.ts.net"; vazio = só loopback, comportamento de hoje
allowed_users = []    # valores de Tailscale-User-Login liberados pelo serve
```

Com `tailnet_host = ""` o portal se comporta exatamente como hoje, então um clone do repo sem Tailscale não muda de comportamento. `require_key = true` como padrão é mudança deliberada de comportamento local, aprovada no brainstorming.

Chaves correspondentes em `_KEYS` e, onde fizer sentido, em `_ENV` (`config.py:60-86`). `allowed_users` é lista, então precisa do mesmo tratamento de tupla que `trusted_local` recebe em `config.py:114-115`.

## 5. Cliente remoto

Em outra máquina com Claude Code e Tailscale:

```toml
# laya-connector.local.toml
[daemon]
url = "https://laya.<tailnet>.ts.net:8443"
```

mais o mesmo `remote_key` em `.laya-connector/secrets.toml`. O certificado é emitido pelo Tailscale, então o `urllib` valida normalmente — sem pinning e sem `https+insecure`. O `_OPENER` já remove proxies de ambiente e redirecionamentos, então o bearer não escapa (`client.py:19`).

Portal: abrir `https://laya.<tailnet>.ts.net` em qualquer dispositivo do tailnet. Nada a instalar além do cliente Tailscale.

## 6. Setup e autostart

`scripts/setup.sh`, de forma idempotente:

1. instala o Tailscale se faltar (`curl -fsSL https://tailscale.com/install.sh | sh`);
2. garante `tailscaled` ativo (`systemctl is-active tailscaled`, senão `systemctl enable --now`);
3. se não estiver logado, **para e instrui**: `tailscale up --hostname=laya` exige login no navegador uma vez e não pode ser automatizado;
4. só **depois** do ingresso, descobre o nome do nó via `tailscale status --json` e grava `tailnet_host` em `laya-connector.local.toml` com `config.update_toml_file`;
5. aplica os dois `tailscale serve --bg` se `tailscale serve status` não os mostrar.

A ordem dos passos 3 e 4 importa: o nome do tailnet não existe antes do login. O projeto já corrigiu uma inversão desse tipo em `8f3ca72`.

`scripts/autostart.sh` verifica `tailscaled` e a configuração do `serve` antes de subir daemon e portal; `--bg` persiste, então o caminho normal é só conferir. Falha de Tailscale **não** pode impedir o uso local — mesma postura fail-open do resto do projeto.

`scripts/setup.ps1` não muda: o Tailscale vive no WSL.

## 7. Doctor

`doctor.py` passa a reportar, sem travar quando o Tailscale não existe:

- estado do nó (`tailscale status --json`: logado, nome, IP do tailnet);
- as duas rotas de `serve` configuradas ou ausentes;
- modo de autenticação (`require_key`, chave presente), substituindo a linha de `doctor.py:37`;
- `tailnet_host` e `allowed_users` do portal, e um aviso se `tailnet_host` estiver preenchido com `allowed_users` vazio — portal remoto que recusa todo mundo.

## 8. Arquivos tocados

| Arquivo | Mudança |
|---|---|
| `src/laya_connector/daemon.py` | `require_key` no `OriginAuth`; `check_bind` mais restrito |
| `src/laya_connector/client.py` | bearer sempre |
| `src/laya_connector/portal.py` | allowlist de host/origin; porteiro de identidade em `GET` e `POST` |
| `src/laya_connector/config.py` | `require_key`, `tailnet_host`, `allowed_users` |
| `src/laya_connector/doctor.py` | relatório de tailnet, `serve` e modo de auth |
| `laya-connector.toml` | novos padrões, `host = "127.0.0.1"` |
| `scripts/setup.sh`, `scripts/autostart.sh` | Tailscale, `serve`, detecção de `tailnet_host` |
| `README.md` | seção de acesso remoto; remover o aviso de `portproxy`, agora sem efeito |
| `PRODUCT.md` | Operating Context e Capabilities: o portal deixa de ser só loopback de fato |
| `tests/` | ver secção 9 |

`DESIGN.md`, `contracts/*.schema.json`, `packages/` e `apps/web` **não** mudam: nenhuma tela nova, nenhuma mudança de formato de resposta. `bin/laya_contracts.py` deve continuar gerando saída idêntica, e os testes que falham quando o gerado está velho seguem valendo como guarda.

## 9. Testes

Todos sem modelo e sem rede, como o resto de `uv run pytest`. O `serve` não é simulado: o que se testa é o contrato que ele cumpre (requisição de loopback com, ou sem, cabeçalho de identidade).

**`OriginAuth` com `require_key = true`:** loopback sem chave devolve 401; chave válida passa; chave errada devolve 401; IP do tailnet (`100.64.0.0/10`) com chave passa — teste de unidade do middleware, já que na topologia real o daemon só escuta loopback. Com `require_key = false`: comportamento atual preservado.

**`check_bind`:** recusa host fora de loopback sem `remote_key`; recusa fora de loopback com `require_key = false`; aceita `127.0.0.1`.

**`DaemonClient._headers`:** anexa bearer para URL loopback (regressão da mudança de `client.py:54`); não anexa quando não há chave.

**Portal (`make_handler`):** `Host` do tailnet com login liberado devolve 200; login desconhecido 403; sem cabeçalho 403; `Host` `localhost` 200 como hoje; `Host` desconhecido 421 como hoje; `POST /api/ask` com `Host` do tailnet e login não liberado devolve 403 **sem** chamar o `ask` injetado; `Origin` `https://<tailnet_host>` aceito, outro 403.

**`config.load`:** `allowed_users` chega como tupla; `tailnet_host` vazio mantém a allowlist atual.

## 10. Riscos

| Risco | Mitigação |
|---|---|
| `tailscale up` precisa de login manual; autostart não resolve sozinho | setup detecta e instrui; autostart segue local-only se faltar |
| Dispositivo *tagged* não recebe identidade e toma 403 | documentado no README; `doctor` explica |
| `require_key = true` quebra algum chamador local esquecido | busca por usos de `DaemonClient` já feita (`client.py`, `hook`, `mcp`, `portal`, `doctor`, `control`, `ask`); todos carregam config do repo |
| `tailnet_host` preenchido com `allowed_users` vazio tranca o portal | aviso no `doctor` |
| Porta 8443 ocupada no nó | `serve` falha visivelmente; porta configurável |
