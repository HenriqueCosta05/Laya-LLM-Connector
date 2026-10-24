#!/usr/bin/env sh
# Logon routine, started by the Windows task from scripts/install-autostart.ps1:
# run setup.sh (refresh the daemon venv, start the daemon, run the doctor), then
# stay attached so WSL's idle shutdown does not take the daemon down with it.
cd "$(dirname "$0")/.."

# wsl.exe --exec skips the login shell, so uv's install dir is not on PATH yet.
PATH="${XDG_BIN_HOME:-$HOME/.local/bin}:$HOME/.cargo/bin:$PATH"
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

exec sleep infinity
