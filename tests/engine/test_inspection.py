from datetime import UTC, datetime

from engine.core.context import RequestContext
from engine.core.inspection import extract_inspectable_texts


def _ctx(**overrides) -> RequestContext:
    data = {
        "source_ip": "127.0.0.1",
        "method": "POST",
        "path": "/search",
        "query_params": {"q": "hello"},
        "headers": {"user-agent": "Mozilla/5.0"},
        "body": "name=alice",
        "timestamp": datetime.now(UTC),
        "request_id": "req-1",
    }
    data.update(overrides)
    return RequestContext(**data)


def test_all_locations_extracted_with_correct_labels():
    items = extract_inspectable_texts(_ctx())
    locations = {item.location: item.text for item in items}

    assert locations["path"] == "/search"
    assert locations["query:q"] == "hello"
    assert locations["header:user-agent"] == "mozilla/5.0"
    assert locations["body"] == "name=alice"


def test_empty_values_are_skipped():
    ctx = _ctx(
        path="",
        query_params={"empty": "", "ok": "val"},
        headers={"x-empty": "", "host": "localhost"},
        body="",
    )
    items = extract_inspectable_texts(ctx)
    locations = [item.location for item in items]

    assert "path" not in locations
    assert "query:empty" not in locations
    assert "header:x-empty" not in locations
    assert "body" not in locations
    assert "query:ok" in locations
    assert "header:host" in locations


def test_double_encoded_query_value_is_decoded():
    ctx = _ctx(query_params={"q": "%253Cscript%253E"})
    items = extract_inspectable_texts(ctx)
    by_loc = {item.location: item.text for item in items}

    assert by_loc["query:q"] == "<script>"


def test_body_decodes_plus_as_space_but_path_does_not():
    ctx = _ctx(path="/a+b", body="hello+world")
    items = extract_inspectable_texts(ctx)
    by_loc = {item.location: item.text for item in items}

    assert by_loc["path"] == "/a+b"
    assert by_loc["body"] == "hello world"


def test_query_params_capped_at_50():
    many_params = {f"k{i}": f"v{i}" for i in range(80)}
    ctx = _ctx(query_params=many_params)
    items = extract_inspectable_texts(ctx)
    query_items = [item for item in items if item.location.startswith("query:")]

    assert len(query_items) == 50


def test_redacted_secrets_never_appear_in_clear():
    ctx = _ctx(
        headers={"authorization": "[REDACTED]", "cookie": "[REDACTED]"},
        body="password=[REDACTED]",
    )
    items = extract_inspectable_texts(ctx)
    joined = " ".join(item.text for item in items)

    assert "[redacted]" in joined
    assert "secret-token" not in joined