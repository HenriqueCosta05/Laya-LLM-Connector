from datetime import datetime, timezone

from laya_connector import contracts, metrics
from laya_connector.portal import daemon_status
from tests.conftest import REPO
from tests.test_metrics import KEY, sample, write_log


def summary_schema():
    return contracts.schema_by_title(REPO, "Summary")


def test_generated_typescript_is_current():
    assert contracts.main(REPO, ["--check"], say=lambda _: None) == 0


def test_snapshot_conforms_to_the_summary_contract(tmp_path):
    write_log(tmp_path / ".laya-connector" / "logs", "2026-10.jsonl",
              sample() + [{"ts": "2026-10-03T00:00:00+00:00", "action": "mystery", "prompt": KEY}])
    snap = metrics.snapshot(tmp_path, now=datetime(2026, 10, 3, tzinfo=timezone.utc))
    assert contracts.validate(snap, summary_schema()) == []


def test_empty_snapshot_conforms(tmp_path):
    assert contracts.validate(metrics.snapshot(tmp_path), summary_schema()) == []


def test_validate_reports_path_and_reason():
    schema = summary_schema()
    errors = contracts.validate({"total": True, "latency": {"histogram": [[1]]}}, schema)
    assert "$.total: expected integer, got bool" in errors
    assert "$: missing 'generated'" in errors
    assert any(e.startswith("$.latency.histogram[0]: needs at least 2") for e in errors)


def test_daemon_status_conforms_for_ok_and_failure(cfg):
    from laya_connector.client import DaemonError

    class Up:
        def health(self):
            return {"status": "ok"}

    class Down:
        def health(self):
            raise DaemonError("unavailable", "connection refused")

    schema = contracts.schema_by_title(REPO, "DaemonStatus")
    assert daemon_status(cfg, Up()) == {"state": "ok", "detail": None, "url": cfg.daemon_url}
    down = daemon_status(cfg, Down())
    assert down["state"] == "unavailable"
    assert contracts.validate(down, schema) == []


def test_ts_type_shapes():
    assert contracts.ts_type({"type": ["string", "null"]}) == "string | null"
    assert contracts.ts_type({"type": "array", "prefixItems": [{"type": "string"}, {"type": "integer"}]}) \
        == "[string, number]"
    assert contracts.ts_type({"type": "array", "items": {"type": ["number", "null"]}}) == "Array<number | null>"
    assert contracts.ts_type({"type": "object", "additionalProperties": {"$ref": "#/$defs/Q"}}) == "Record<string, Q>"
    assert contracts.ts_type({"enum": ["a", "b"]}) == "'a' | 'b'"


def test_design_tokens_split_schemes_and_parse_scalars():
    md = ('---\nname: X\ncolors:\n  bg: "#000"\n  bg-light: "#fff"\ntypography:\n  body:\n'
          '    fontWeight: 400\n    lineHeight: 1.5\nspacing:\n  "4": "4px"\n---\n# body\n')
    tokens = contracts.design_tokens(md)
    assert tokens["colors"] == {"dark": {"bg": "#000"}, "light": {"bg": "#fff"}}
    assert tokens["typography"]["body"] == {"fontWeight": 400, "lineHeight": 1.5}
    assert tokens["spacing"] == {"4": "4px"}


def test_design_tokens_require_a_light_variant():
    import pytest
    with pytest.raises(ValueError, match="bg"):
        contracts.design_tokens('---\ncolors:\n  bg: "#000"\n---\n')


def test_editor_limits_match_the_contract():
    # packages/contracts/src/questions.ts checks drafts before they are sent; its limits must be the
    # ones the portal enforces, or the editor would accept what the API then refuses (or vice versa).
    import re

    from laya_connector import ask

    source = (REPO / "packages/contracts/src/questions.ts").read_text(encoding="utf-8")
    ts = {name: int(value) for name, value in re.findall(r"export const (MAX_\w+) = (\d+)", source)}
    defs = contracts.schema_by_title(REPO, "AskRequest")
    assert ts["MAX_QUESTIONS"] == defs["properties"]["questions"]["maxProperties"]
    assert ts["MAX_CHOICE_OPTIONS"] == defs["$defs"]["ChoiceQuestion"]["properties"]["criteria"]["maxProperties"]
    assert ts["MAX_SCORE_LEVELS"] == defs["$defs"]["ScoreQuestion"]["properties"]["criteria"]["maxItems"]
    assert ts["MAX_STATE_CHARS"] == ask.MAX_STATE_CHARS


def test_validate_one_of_picks_the_single_match_and_flags_ambiguity():
    schema = {"oneOf": [{"type": "string"}, {"type": "integer"}]}
    assert contracts.validate("x", schema) == []
    # No alternative fits: report the shortest failure list, the first one on a tie.
    assert contracts.validate(None, schema) == ["$: expected string, got NoneType"]
    ambiguous = {"oneOf": [{"type": "number"}, {"type": "integer"}]}
    assert contracts.validate(3, ambiguous) == ["$: matches 2 alternatives, expected exactly one"]


def test_validate_const_and_enum():
    assert contracts.validate("a", {"const": "a"}) == []
    assert contracts.validate("b", {"const": "a"}) == ["$: expected 'a', got 'b'"]
    assert contracts.validate("c", {"enum": ["a", "b"]}) == ["$: 'c' not in ['a', 'b']"]


def test_validate_string_length_counts_stripped_text():
    assert contracts.validate("  ", {"type": "string", "minLength": 1}) == ["$: must not be empty"]
    assert contracts.validate(" ab ", {"type": "string", "minLength": 3}) == ["$: needs at least 3 characters"]


def test_validate_number_bounds_ignore_bools():
    schema = {"type": ["integer", "boolean"], "minimum": 1, "maximum": 3}
    assert contracts.validate(0, schema) == ["$: must be >= 1"]
    assert contracts.validate(4, schema) == ["$: must be <= 3"]
    assert contracts.validate(False, schema) == []


def test_validate_object_counts_and_additional_properties():
    schema = {"type": "object", "properties": {"a": {"type": "integer"}}, "required": ["a"],
              "minProperties": 2, "maxProperties": 2, "additionalProperties": False}
    assert contracts.validate({}, schema) == ["$: missing 'a'", "$: needs at least 2 entries"]
    assert contracts.validate({"a": 1, "b": 2, "c": 3}, schema) == [
        "$: allows at most 2 entries", "$: unexpected 'b'", "$: unexpected 'c'"]
    typed_extra = {"type": "object", "additionalProperties": {"type": "string"}}
    assert contracts.validate({"k": 1}, typed_extra) == ["$.k: expected string, got int"]


def test_validate_array_bounds_prefix_items_and_closed_tuples():
    schema = {"type": "array", "prefixItems": [{"type": "string"}], "items": False, "minItems": 1, "maxItems": 1}
    assert contracts.validate([], schema) == ["$: needs at least 1 items"]
    assert contracts.validate(["a", "b"], schema) == ["$: allows at most 1 items", "$: unexpected item 1"]
    assert contracts.validate([1], schema) == ["$[0]: expected string, got int"]
    assert contracts.validate([1, "x"], {"type": "array", "items": {"type": "integer"}}) == [
        "$[1]: expected integer, got str"]
