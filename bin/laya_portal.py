# /// script
# requires-python = ">=3.11"
# dependencies = []
# ///
"""Serve the local portal (JSON API + built web app) on 127.0.0.1."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))

from laya_connector import portal  # noqa: E402

if __name__ == "__main__":
    sys.exit(portal.main(ROOT, sys.argv[1:]))
