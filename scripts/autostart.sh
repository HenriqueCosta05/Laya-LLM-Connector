#!/usr/bin/env sh
# Logon routine, started by the Windows task from scripts/install-autostart.ps1:
# run setup.sh (refresh the daemon venv, start the daemon, run the doctor), serve the
# local portal, then stay attached so WSL's idle shutdown does not take them down.
cd "$(dirname "$0")/.."

# wsl.exe --exec skips the login shell, so uv's (and pnpm's) install dirs are not on PATH yet.
PATH="${XDG_BIN_HOME:-$HOME/.local/bin}:$HOME/.cargo/bin:${PNPM_HOME:-$HOME/.local/share/pnpm}:$PATH"
export PATH

mkdir -p .laya-connector/logs
log=.laya-connector/logs/autostart.log
{
  echo "== $(date '+%Y-%m-%d %H:%M:%S') autostart"
  if ! sh scripts/setup.sh; then
    # Setup can fail offline or on a flaky doctor; an already prepared venv still serves.
    echo "setup.sh failed; trying to start the daemon anyway"
    uv run --script bin/laya_daemon.py start
  fi
} >"$log" 2>&1

# Node is only needed to build the web app once; the portal itself is stdlib Python.
if [ ! -f apps/web/dist/client/index.html ] && command -v pnpm >/dev/null 2>&1; then
  { pnpm install --frozen-lockfile && pnpm build; } >.laya-connector/logs/portal-build.log 2>&1
fi
# JSON API + web app on 127.0.0.1 ([portal] port, 8765 by default); the page polls it.
PYTHONUNBUFFERED=1 uv run --script bin/laya_portal.py >.laya-connector/logs/portal.log 2>&1 &

exec sleep infinity
