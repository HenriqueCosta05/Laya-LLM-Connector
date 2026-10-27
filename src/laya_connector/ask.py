"""Free-form questions for the portal: AskRequest -> /v1/systemone -> AskResult (contracts/*.schema.json).

Answers go through translate.parse_answer, so a confidence shown here is the same number the hook
and the MCP tools act on. Nothing is logged: the shadow log is the hook's, and this is a playground.
"""
from __future__ import annotations

import json
import time
from pathlib import Path

from . import contracts
from .client import DaemonClient, DaemonError
from .config import Config
from .schemas import load_schemas
from .translate import parse_answer

# Mirrors laya.serve.MAX_STATE_CHARS, so an oversized state fails here with a clear message
# instead of as an opaque 4xx from the daemon. The daemon still enforces its own cap.
MAX_STATE_CHARS = 50_000
DEFAULT_THRESHOLD = 0.5


class AskError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status


def question_sets(root: Path) -> list[dict]:
    """Every schemas/*.json question set, as QuestionSet."""
    return [{"name": s.name, "version": s.version, "description": s.description, "state_key": s.state_key,
             "classifiable": s.classifiable, "questions": s.questions, "thresholds": s.thresholds}
            for s in load_schemas(root / "schemas").values()]


def _state_chars(state) -> int:
    return len(state) if isinstance(state, str) else len(json.dumps(state, ensure_ascii=False))


def check_request(root: Path, body) -> None:
    errors = contracts.validate(body, contracts.schema_by_title(root, "AskRequest"))
    if errors:
        raise AskError(422, "; ".join(errors[:5]))
    unknown = set(body.get("thresholds", {})) - set(body["questions"])
    if unknown:
        raise AskError(422, f"thresholds for unknown questions: {sorted(unknown)}")
    chars = _state_chars(body["state"])
    if chars > MAX_STATE_CHARS:
        raise AskError(422, f"state too large ({chars} > {MAX_STATE_CHARS} chars)")


def _probabilities(answer: dict) -> list[list]:
    if answer["type"] == "noul":
        p = float(answer["noul"])
        ranked = [["true", p], ["false", 1.0 - p]]
    else:
        legend = answer.get("legend") or {}
        ranked = [[str(legend.get(k, k)), float(v)] for k, v in answer["probabilities"].items()]
    return sorted(ranked, key=lambda kv: kv[1], reverse=True)


def read_answers(questions: dict, thresholds: dict, result: dict) -> dict[str, dict]:
    out = {}
    for qid in questions:
        answer = result["answers"].get(qid)
        if answer is None:
            continue
        threshold = float(thresholds.get(qid, DEFAULT_THRESHOLD))
        d = parse_answer(qid, answer, threshold)
        out[qid] = {"type": d.type, "label": d.label, "value": d.value, "confidence": d.confidence,
                    "threshold": threshold, "low": d.low,
                    "runner_up": list(d.runner_up) if d.runner_up else None,
                    "probabilities": _probabilities(answer)}
    return out


def ask(cfg: Config, body, client: DaemonClient | None = None, clock=time.perf_counter) -> dict:
    check_request(cfg.root, body)
    client = client or DaemonClient(cfg.daemon_url, cfg.remote_key)
    questions, thresholds = body["questions"], body.get("thresholds", {})
    started = clock()
    try:
        result = client.predict({"state": body["state"], "questions": questions, "model": cfg.checkpoint},
                                timeout=cfg.mcp_timeout_base + cfg.mcp_timeout_per_item)
    except DaemonError as exc:
        if exc.kind == "timeout":
            raise AskError(504, f"Laya did not answer in time ({exc.detail})") from exc
        if exc.kind == "http" and exc.detail[:1] == "4":
            raise AskError(422, f"Laya refused the request: {exc.detail}") from exc
        raise AskError(502, f"Laya daemon {exc.kind}: {exc.detail}") from exc
    latency_ms = round((clock() - started) * 1000, 1)
    try:
        answers = read_answers(questions, thresholds, result)
    except (KeyError, TypeError, ValueError) as exc:
        raise AskError(502, f"unexpected answer from Laya: {exc!r}") from exc
    usage = result.get("usage") or {}
    routing = result.get("routing") or {}
    return {"answers": answers, "model": str(routing.get("model") or result.get("model") or cfg.checkpoint),
            "latency_ms": latency_ms,
            "usage": {"state_tokens": usage.get("state_tokens") if isinstance(usage.get("state_tokens"), int) else None,
                      "truncated": bool(usage.get("truncated", False)),
                      "truncated_questions": [str(q) for q in usage.get("truncated_questions") or []]}}
