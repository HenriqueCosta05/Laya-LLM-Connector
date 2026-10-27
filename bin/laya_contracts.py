# /// script
# requires-python = ">=3.11"
# dependencies = []
# ///
"""Generate packages/contracts and packages/tokens from contracts/*.schema.json and DESIGN.md."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))

from laya_connector import contracts  # noqa: E402

if __name__ == "__main__":
    sys.exit(contracts.main(ROOT, sys.argv[1:]))
