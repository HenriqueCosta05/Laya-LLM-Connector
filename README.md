# Laya + Claude Code Connector

Gateway entre o [Laya](https://github.com/NandhaKishorM/laya), um motor de decisão local que não gera texto, e o Claude Code. Os resultados chegam ao Claude no menor número de tokens possível:

- **Hook `UserPromptSubmit`**: a cada prompt, faz uma chamada ao Laya e injeta uma linha como `[laya] task=refactor .82 | risk=cross-module | repo_ctx`. Bloqueia prompts com segredos colados e mostra avisos ou sugestões de modelo só para você.
- **Servidor MCP `laya`**: `laya_classify`, `laya_filter_sources` e `laya_check_claim` classificam itens em lote. Você passa *caminhos* em vez de colar conteúdo, e a resposta vem em texto compacto.
- **Daemon local**: o servidor oficial do Laya com autenticação por origem. A própria máquina acessa sem chave; qualquer outra origem precisa de `Authorization: Bearer <remote_key>`.

## Requisitos
- [`uv`](https://docs.astral.sh/uv/getting-started/installation/)
- ~2 GB de RAM livres e ~1,5 GB de disco para o checkpoint `laya-multilingual`. GPU é opcional.

## Instalação
```bash
git clone https://github.com/HenriqueCosta05/Laya-LLM-Connector.git && cd ./Laya-LLM-Connector
uv run --script bin/laya_setup.py        # venv do daemon, torch (GPU→CPU), laya, chave, checkpoint
uv run --script bin/laya_daemon.py start
uv run --script bin/laya_doctor.py       # confere daemon, auth e latência
```
Ou tudo de uma vez, instalando o `uv` se faltar:
```bash
sh scripts/setup.sh                      # Linux, WSL ou macOS (--no-start só prepara)
```
```powershell
powershell -ExecutionPolicy ByPass -File scripts\setup.ps1          # Windows: só instala o uv (para hook e MCP)
powershell -ExecutionPolicy ByPass -File scripts\setup.ps1 -Daemon  # Windows hospedando o daemon
```
Depois abra a pasta no Claude Code. Ele lê `.claude/settings.json` (o hook) e `.mcp.json` (o servidor MCP) e pede sua aprovação na primeira vez.

**Claude Code no Windows com o projeto no WSL:** rode setup e daemon *dentro* do WSL. O Claude Code no Windows acessa o daemon por `localhost`.

> **Atenção (WSL):** por padrão o daemon confia no gateway do WSL (faixa `172.16.0.0/12`) para que o Windows o acesse sem chave. Com `netsh portproxy` no Windows ou rede WSL no modo *mirrored*, o tráfego externo chega com a origem do gateway e **ignora a `remote_key`**. Nesse caso defina `[daemon] trust_wsl_gateway = false` em `laya-connector.local.toml`.

### Iniciar com o Windows e usar em todo projeto
```powershell
powershell -ExecutionPolicy ByPass -File \\wsl.localhost\Ubuntu\<caminho>\scripts\install-autostart.ps1   # -Uninstall remove
```
Cria a tarefa agendada `Laya Connector`, que no logon roda `scripts/autostart.sh` dentro do WSL: executa o `setup.sh` (log em `.laya-connector/logs/autostart.log`) e mantém o WSL aberto para o daemon não ser encerrado por ociosidade. Para ter o Laya fora deste repositório, registre o hook com `--global` (ele fica em silêncio aqui, onde o hook do projeto já roda) e o servidor MCP em escopo de usuário. As ferramentas MCP leem caminhos relativos ao projeto aberto no Claude Code.

## Configuração
- `laya-connector.toml`: padrões portáveis (versionado).
- `laya-connector.local.toml`: ajustes desta máquina, por exemplo `[daemon] device = "cpu"` ou `url` de um daemon remoto (ignorado pelo git).
- `.laya-connector/secrets.toml`: `remote_key` gerada pelo setup (ignorado pelo git). Clientes remotos usam a mesma chave em `[secrets] remote_key`.
- `schemas/*.json`: as perguntas enviadas ao Laya. Edite `schemas/hook.json` para reduzir a latência do hook.

## Comandos do daemon
`uv run --script bin/laya_daemon.py start | stop | status | logs`

## Portal local
```bash
pnpm install && pnpm build                 # uma vez (e depois de atualizar): constrói apps/web
uv run --script bin/laya_portal.py --open  # http://localhost:8765
```
Duas telas:
- **Desempenho**: a saúde do hook e a prontidão para fine-tuning a partir de `.laya-connector/logs/*.jsonl` (latência contra o timeout, `fail_open`, bloqueios, tier sugerido, confiança por pergunta e os prompts de baixa confiança), mais o estado do daemon. Atualiza sozinha. Os prompts aparecem mascarados e truncados. As chamadas MCP não são registradas no log e por isso não aparecem.
- **Perguntas**: monte um pedido tipado (state em texto ou JSON + perguntas `choice`, `score` e `noul` com critérios e limiar de confiança), envie ao Laya e veja cada resposta com a confiança e a probabilidade de cada opção. Parte de um conjunto de `schemas/*.json` (o texto vai sob o `state_key`, como no hook) ou de um JSON colado no formato de `/v1/systemone` (`{ state, questions }`; o `model` é ignorado). A confiança é a mesma `answer_confidence` que o hook e o MCP usam. Nada vai para o log; o rascunho fica só no navegador.

O portal escuta **só em `127.0.0.1`** (porta em `[portal] port`), recusa `Host` desconhecido (proteção contra DNS rebinding) e não envia CORS. O único `POST` (`/api/ask`) não grava nada, exige `application/json` e recusa `Origin` de outro site, para que uma página qualquer não use o seu Laya. Com a tarefa de logon instalada, `autostart.sh` o inicia (e constrói o app se faltar o build), e o instalador cria o atalho **Laya Portal** no Menu Iniciar (`-NoShortcut` pula). Log em `.laya-connector/logs/portal.log`.

Estrutura:
- `contracts/*.schema.json`: contrato da API (fonte da verdade). `uv run --script bin/laya_contracts.py` gera `packages/contracts/src/api.gen.ts` e, a partir do `DESIGN.md`, `packages/tokens/src/tokens.gen.ts`. Os testes Python validam as respostas contra os schemas e falham se o código gerado estiver desatualizado.
- `packages/contracts`: tipos, cliente HTTP e regras de apresentação (graus, tons, formatação pt-BR) compartilhados entre clientes.
- `packages/tokens`: design tokens do `DESIGN.md`, usados no tema MUI.
- `apps/web`: TanStack Start (modo SPA) + rsbuild + MUI. `pnpm dev` abre em `http://127.0.0.1:3000` com `/api` encaminhado ao portal.

## Testes
`uv run pytest`: rodam sem modelo e sem rede. `pnpm check`: contratos atualizados, tipos, lint e formatação do web.

## Limitações
- Sem fine-tuning, os rótulos de tarefa e risco são aproximados. A linha `[laya]` é só uma dica, e o log em `.laya-connector/logs/` serve para treinar um checkpoint depois.
- O guard do Laya é fraco contra injeção embutida em documentos. Segredos são detectados por regex, sem depender do modelo.
- Em CPU, se o hook passar do timeout ele simplesmente não injeta nada. Use o `doctor` para medir.
