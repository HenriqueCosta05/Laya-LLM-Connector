"""Idempotent setup of the daemon host: venv, torch (GPU probe -> CPU fallback), laya, key, model."""
from __future__ import annotations

import os
import secrets
import subprocess

from . import config
from .control import venv_python

LAYA_REQUIREMENT = "laya[serve]==0.4.13"
DAEMON_PYTHON = "3.12"
PROBE = (
    "import torch\n"
    "d = 'cuda' if torch.cuda.is_available() else "
    "('mps' if getattr(torch.backends, 'mps', None) and torch.backends.mps.is_available() else 'cpu')\n"
    "x = torch.ones(8, device=d)\n"
    "print(d if float((x * 2).sum()) == 16.0 else 'bad')\n"
)
WARMUP = "from laya.serve import build_router; build_router()"


def setup(cfg: config.Config, runner=subprocess.run, uv: str = "uv", say=print) -> int:
    python = venv_python(cfg.root)

    def step(title: str, cmd: list[str], env: dict | None = None) -> bool:
        say(f"-> {title}")
        done = runner(cmd, capture_output=True, text=True, cwd=cfg.root, env=env)
        if done.returncode != 0:
            say(f"[!!] {title} failed:\n{(done.stderr or done.stdout)[-2000:]}")
            return False
        return True

    def probe() -> str | None:
        done = runner([str(python), "-c", PROBE], capture_output=True, text=True, cwd=cfg.root)
        out = (done.stdout or "").strip()
        return out if done.returncode == 0 and out in ("cuda", "mps", "xpu", "cpu") else None

    if not python.exists() and not step("create .venv-daemon",
                                        [uv, "venv", ".venv-daemon", "--python", DAEMON_PYTHON]):
        return 1
    device = _install_torch(cfg, step, probe, [uv, "pip", "install", "--python", str(python)], say)
    if device is None:
        return 1
    say(f"torch device: {device}")
    if not step(f"install {LAYA_REQUIREMENT}", [uv, "pip", "install", "--python", str(python), LAYA_REQUIREMENT]):
        return 1

    if not cfg.remote_key and not _existing_key(cfg):
        _create_private(cfg.secrets_path)
        _tighten(cfg.secrets_path)
        config.update_toml_file(cfg.secrets_path, "secrets", "remote_key", secrets.token_urlsafe(32))
        say("generated remote_key in .laya-connector/secrets.toml")
    _tighten(cfg.secrets_path)

    effective = config.load(cfg.root)
    warm_env = {**os.environ, "LAYA_MODELS": effective.checkpoint, "LAYA_PRELOAD": "1", "LAYA_MAX_LOADED": "1"}
    warm_env.pop("LAYA_API_KEY", None)
    warm_env.pop("LAYA_DEVICE", None)
    if effective.device:
        warm_env["LAYA_DEVICE"] = effective.device
    if not step(f"download and load checkpoint '{effective.checkpoint}'", [str(python), "-c", WARMUP], env=warm_env):
        return 1
    say("setup complete: start the daemon with `uv run --script bin/laya_daemon.py start`")
    return 0


def _install_torch(cfg: config.Config, step, probe, pip: list[str], say) -> str | None:
    """The device torch runs on: the auto backend first, CPU torch (pinned in local.toml) if that fails."""
    if not step("install torch (auto backend)", [*pip, "--torch-backend=auto", "torch"]):
        return None
    device = probe()
    if device is not None:
        return device
    say("GPU probe failed; falling back to CPU torch")
    if not step("install torch (cpu)", [*pip, "--torch-backend=cpu", "--reinstall-package", "torch", "torch"]):
        return None
    device = probe()
    if device is None:
        say("[!!] torch does not run on this host")
        return None
    config.update_toml_file(cfg.local_path, "daemon", "device", "cpu")
    return device


def _create_private(path) -> None:
    """Create an empty file with mode 0600 before any secret is written (POSIX only)."""
    if os.name == "nt" or path.exists():
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    os.close(os.open(path, os.O_CREAT | os.O_WRONLY, 0o600))


def _tighten(path) -> None:
    if os.name != "nt" and path.exists():
        os.chmod(path, 0o600)


def _existing_key(cfg: config.Config) -> bool:
    return bool(config.load(cfg.root).remote_key)
