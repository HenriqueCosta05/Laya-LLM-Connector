"""Shadow log -> performance summary: the domain behind the portal API (/api/summary)."""
from __future__ import annotations

import json
import re
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

from . import config as config_mod
from .paths import truncate
from .secrets_scan import mask_secrets

ACTIONS = ("inject", "warn", "skip", "block", "fail_open")
TIERS = ("small", "mid", "frontier")
LATENCY_BUCKETS = (250, 500, 1000, 1500, 2000, 2500, 3000)
EXCERPT_CHARS = 140
RECENT = 12
LOW_EXAMPLES = 8


def load_records(log_dir: Path) -> tuple[list[dict], int]:
    """Every record of every monthly file, oldest first, plus how many lines were unreadable."""
    records: list[dict] = []
    bad = 0
    for path in sorted(log_dir.glob("*.jsonl")):
        try:
            lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
        except OSError:
            continue
        for line in lines:
            if not line.strip():
                continue
            try:
                rec = json.loads(line)
            except ValueError:
                bad += 1
                continue
            if isinstance(rec, dict) and isinstance(rec.get("ts"), str):
                records.append(rec)
            else:
                bad += 1
    records.sort(key=lambda r: r["ts"])
    return records, bad


def percentile(values: list[float], p: float) -> float | None:
    """Nearest-rank percentile; None for an empty list."""
    if not values:
        return None
    ordered = sorted(values)
    rank = max(1, -(-len(ordered) * p // 100))
    return ordered[int(rank) - 1]


def excerpt(rec: dict) -> str | None:
    prompt = rec.get("prompt")
    if not isinstance(prompt, str):
        return None
    text = re.sub(r"\s+", " ", mask_secrets(prompt)).strip()  # masked again: older lines may predate a pattern
    return truncate(text, EXCERPT_CHARS)


def _latency(rec: dict) -> float | None:
    value = rec.get("latency_ms")
    return float(value) if isinstance(value, (int, float)) and not isinstance(value, bool) else None


def _histogram(values: list[float]) -> list[tuple[int | None, int]]:
    counts = [0] * (len(LATENCY_BUCKETS) + 1)
    for value in values:
        index = next((i for i, upper in enumerate(LATENCY_BUCKETS) if value <= upper), len(LATENCY_BUCKETS))
        counts[index] += 1
    return list(zip((*LATENCY_BUCKETS, None), counts))


def _questions(records: list[dict]) -> dict[str, dict]:
    out: dict[str, dict] = {}
    for rec in records:
        decisions = rec.get("decisions")
        if not isinstance(decisions, dict):
            continue
        for qid, d in decisions.items():
            if not isinstance(d, dict):
                continue
            q = out.setdefault(qid, {"n": 0, "low": 0, "confidence": [], "labels": Counter()})
            q["n"] += 1
            q["low"] += bool(d.get("low"))
            if isinstance(d.get("confidence"), (int, float)):
                q["confidence"].append(float(d["confidence"]))
            q["labels"][str(d.get("label"))] += 1
    for q in out.values():
        conf = q.pop("confidence")
        q["mean_confidence"] = sum(conf) / len(conf) if conf else None
        q["labels"] = q["labels"].most_common()
    return out


def _low_questions(rec: dict) -> list[tuple[str, str, float]]:
    decisions = rec.get("decisions")
    if not isinstance(decisions, dict):
        return []
    return [(qid, str(d.get("label")), float(d.get("confidence") or 0))
            for qid, d in decisions.items() if isinstance(d, dict) and d.get("low")]


def _daily(records: list[dict]) -> list[dict]:
    days: dict[str, list[dict]] = {}
    for rec in records:
        days.setdefault(rec["ts"][:10], []).append(rec)
    rows = []
    for day, recs in sorted(days.items()):
        latencies = [v for v in map(_latency, recs) if v is not None]
        rows.append({"day": day, "total": len(recs),
                     "classified": sum(isinstance(r.get("decisions"), dict) for r in recs),
                     "fail_open": sum(r.get("action") == "fail_open" for r in recs),
                     "p50": percentile(latencies, 50)})
    return rows


def summarize(records: list[dict], timeout_ms: float, bad_lines: int = 0) -> dict:
    latencies = [v for v in map(_latency, records) if v is not None]
    classified = [r for r in records if isinstance(r.get("decisions"), dict)]
    low_records = [r for r in classified if _low_questions(r)]
    actions = Counter(str(r.get("action")) for r in records)
    return {
        "total": len(records),
        "bad_lines": bad_lines,
        "first": records[0]["ts"] if records else None,
        "last": records[-1]["ts"] if records else None,
        "sessions": len({r["session_id"] for r in records if r.get("session_id")}),
        "actions": [(a, actions.get(a, 0)) for a in ACTIONS]
                   + sorted((a, n) for a, n in actions.items() if a not in ACTIONS),
        "latency": {
            "n": len(latencies), "timeout_ms": timeout_ms,
            "p50": percentile(latencies, 50), "p90": percentile(latencies, 90),
            "p99": percentile(latencies, 99), "max": max(latencies, default=None),
            "over_timeout": sum(v > timeout_ms for v in latencies),
            "histogram": _histogram(latencies),
        },
        "daily": _daily(records),
        "tiers": [(t, sum(r.get("tier") == t for r in records)) for t in TIERS],
        "questions": _questions(classified),
        "training": {
            "classified": len(classified),
            "unique_prompts": len({r.get("prompt_sha256") for r in classified if r.get("prompt_sha256")}),
            "with_low": len(low_records),
        },
        "secrets": Counter(k for r in records for k in (r.get("secrets") or []) if isinstance(k, str)).most_common(),
        "errors": Counter(truncate(str(r.get("error")), 120) for r in records
                          if r.get("action") == "fail_open").most_common(),
        "low_examples": [{"ts": r["ts"], "excerpt": excerpt(r), "low": _low_questions(r)}
                         for r in reversed(low_records[-LOW_EXAMPLES:])],
        "series": [{"ts": r["ts"], "action": str(r.get("action")), "latency_ms": _latency(r)} for r in records],
        "recent": [{"ts": r["ts"], "action": str(r.get("action")), "latency_ms": _latency(r),
                    "tier": r.get("tier"), "excerpt": excerpt(r)} for r in reversed(records[-RECENT:])],
    }


def log_signature(log_dir: Path) -> tuple:
    """Name, size and mtime of every shadow log: changes whenever the hook appends a record."""
    if not log_dir.is_dir():
        return ()
    return tuple(sorted((p.name, st.st_size, st.st_mtime_ns)
                        for p in log_dir.glob("*.jsonl") if (st := p.stat())))


def snapshot(root: Path, now: datetime | None = None) -> dict:
    """The summary of every shadow log under `root`, stamped with when it was taken."""
    cfg = config_mod.load(root)
    records, bad = load_records(cfg.log_dir)
    summary = summarize(records, cfg.hook_timeout * 1000, bad)
    summary["generated"] = (now or datetime.now(timezone.utc)).isoformat(timespec="seconds")
    return summary
