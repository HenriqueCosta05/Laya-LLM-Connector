import pytest

from laya_connector import ask, contracts
from laya_connector.client import DaemonError
from laya_connector.config import Config
from tests.conftest import REPO

# A real /v1/systemone answer from the multilingual checkpoint, trimmed of fields ask ignores.
REAL_ANSWER = {
    "model": "laya-rl-agent",
    "answers": {
        "architecture": {"type": "choice", "choice": "multirepo",
                         "probabilities": {"monorepo": 0.3219, "multirepo": 0.6781},
                         "confidence": 0.0936, "answer_confidence": 0.6781},
        "priority": {"type": "score", "score": 0.8533, "legend": {"0": "low: pode esperar", "1": "high: urgente"},
                     "probabilities": {"0": 0.1467, "1": 0.8533}, "confidence": 0.3984, "answer_confidence": 0.8533},
        "ready": {"type": "noul", "noul": 0.0107, "confidence": 0.9893, "answer_confidence": 0.9893},
    },
    "usage": {"input_tokens": 131, "state_tokens": 16, "truncated": False, "truncated_questions": []},
    "routing": {"model": "multilingual"},
}

QUESTIONS = {
    "architecture": {"type": "choice", "instructions": "Qual arquitetura?",
                     "criteria": {"monorepo": "monorepo", "multirepo": "repos separados"}},
    "priority": {"type": "score", "instructions": "Qual a urgência?",
                 "criteria": ["low: pode esperar", "high: urgente"]},
    "ready": {"type": "noul", "instructions": "Há informação suficiente?"},
}


class FakeClient:
    def __init__(self, answer=None, error=None):
        self.answer, self.error, self.sent = answer, error, None

    def predict(self, payload, timeout=None):
        self.sent = payload
        if self.error:
            raise self.error
        return self.answer


def request(**overrides):
    return {"state": {"objective": "Integrar Claude Code com Laya"}, "questions": QUESTIONS,
            "thresholds": {"architecture": 0.7}, **overrides}


@pytest.fixture
def cfg():
    # ask validates against contracts/, so the root must be the repository.
    return Config(root=REPO)


def test_ask_reads_answers_like_the_hook(cfg):
    client = FakeClient(REAL_ANSWER)
    ticks = iter([10.0, 10.25])
    result = ask.ask(cfg, request(), client, clock=lambda: next(ticks))
    assert client.sent == {"state": {"objective": "Integrar Claude Code com Laya"}, "questions": QUESTIONS,
                           "model": cfg.checkpoint}
    a = result["answers"]
    assert list(a) == ["architecture", "priority", "ready"]
    assert a["architecture"]["label"] == "multirepo" and a["architecture"]["confidence"] == 0.6781
    assert a["architecture"]["low"] is True and a["architecture"]["threshold"] == 0.7  # 0.68 < 0.7
    assert a["architecture"]["runner_up"] == ["monorepo", 0.3219]
    assert a["priority"]["label"] == "high" and a["priority"]["value"] == 0.8533
    assert a["priority"]["probabilities"][0] == ["high: urgente", 0.8533]
    assert a["ready"]["label"] == "false" and a["ready"]["low"] is False
    assert a["ready"]["probabilities"] == [["false", pytest.approx(0.9893)], ["true", 0.0107]]
    assert result["latency_ms"] == 250.0 and result["model"] == "multilingual"
    assert result["usage"] == {"state_tokens": 16, "truncated": False, "truncated_questions": []}


def test_ask_result_conforms_to_contract(cfg):
    result = ask.ask(cfg, request(), FakeClient(REAL_ANSWER))
    assert contracts.validate(result, contracts.schema_by_title(REPO, "AskResult")) == []


def test_question_sets_conform_to_contract():
    sets = ask.question_sets(REPO)
    assert {"hook", "task_kind", "claim_check"} <= {s["name"] for s in sets}
    assert contracts.validate(sets, contracts.schema_by_title(REPO, "QuestionSetList")) == []


@pytest.mark.parametrize("body, fragment", [
    ({"state": "x", "questions": {}}, "at least 1 entries"),
    ({"state": "x", "questions": {"q": {"type": "choice", "instructions": "?", "criteria": {"a": "a"}}}},
     "at least 2 entries"),
    ({"state": "x", "questions": {"q": {"type": "score", "instructions": "?", "criteria": ["l"] * 33}}},
     "at most 32 items"),
    ({"state": "x", "questions": {"q": {"type": "maybe", "instructions": "?"}}}, "expected"),
    ({"state": "x", "questions": {"q": {"type": "noul", "instructions": "  "}}}, "must not be empty"),
    ({"state": 3, "questions": QUESTIONS}, "expected string|object|array"),
    ({"state": "x", "questions": QUESTIONS, "thresholds": {"ready": 1.5}}, "<= 1"),
    ({"state": "x", "questions": QUESTIONS, "thresholds": {"nope": 0.5}}, "unknown questions"),
    ({"state": "x" * (ask.MAX_STATE_CHARS + 1), "questions": QUESTIONS}, "state too large"),
    (None, "expected object"),
])
def test_check_request_refuses_bad_requests(body, fragment):
    with pytest.raises(ask.AskError) as err:
        ask.check_request(REPO, body)
    assert err.value.status == 422 and fragment in str(err.value)


def test_invalid_request_never_reaches_the_daemon(cfg):
    client = FakeClient(REAL_ANSWER)
    with pytest.raises(ask.AskError):
        ask.ask(cfg, {"state": "x", "questions": {}}, client)
    assert client.sent is None


@pytest.mark.parametrize("error, status", [
    (DaemonError("timeout", "no answer in 11s"), 504),
    (DaemonError("http", '422 {"detail": "too many options"}'), 422),
    (DaemonError("unavailable", "connection refused"), 502),
    (DaemonError("auth", "remote_key invalid or missing"), 502),
])
def test_daemon_errors_map_to_http_status(cfg, error, status):
    with pytest.raises(ask.AskError) as err:
        ask.ask(cfg, request(), FakeClient(error=error))
    assert err.value.status == status


def test_malformed_daemon_answer_is_502(cfg):
    broken = {"answers": {"ready": {"type": "noul"}}}
    with pytest.raises(ask.AskError) as err:
        ask.ask(cfg, request(), FakeClient(broken))
    assert err.value.status == 502
