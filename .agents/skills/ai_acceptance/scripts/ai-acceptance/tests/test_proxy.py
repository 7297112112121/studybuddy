"""AXY-53 代理录制/回放/授权补录契约测试（本地假上游，零真实模型调用）。"""

from __future__ import annotations

import json
from pathlib import Path

import httpx
import pytest

import proxy
import recording
from conftest import DEFAULT_BODY, write_auth

URL_PATH = "/compatible-mode/v1/chat/completions"


def _config(scenario_dir: Path, mode: str, **overrides) -> proxy.ProxyConfig:
    data = {
        "scenario": "demo",
        "mode": mode,
        "scenario_dir": scenario_dir,
        "upstream": "https://upstream.test",
        "auth_path": scenario_dir / "authorization.json",
        "operator": "human",
        "purpose": "acceptance",
    }
    data.update(overrides)
    return proxy.ProxyConfig.model_validate(data)


def _client(app) -> httpx.AsyncClient:
    return httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://proxy.test"
    )


def _upstream(content: str = "你好", content_type: str = "application/json"):
    calls: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        if content_type == "text/event-stream":
            return httpx.Response(
                200,
                headers={"content-type": content_type},
                text=content,
            )
        return httpx.Response(
            200,
            headers={"content-type": content_type},
            json={
                "id": "cmpl-1",
                "choices": [{"message": {"role": "assistant", "content": content}}],
            },
        )

    return httpx.MockTransport(handler), calls


def _fail_transport() -> httpx.MockTransport:
    def handler(request: httpx.Request) -> httpx.Response:
        raise AssertionError(f"回放模式不得调用上游: {request.url}")

    return httpx.MockTransport(handler)


@pytest.mark.asyncio
async def test_record_writes_redacted_interaction_and_metadata(scenario_dir: Path) -> None:
    write_auth(scenario_dir)
    transport, calls = _upstream("你好")
    app = proxy.create_app(
        _config(scenario_dir, "record", operator="ai", purpose="acceptance"),
        upstream_transport=transport,
    )

    async with _client(app) as client:
        response = await client.post(
            URL_PATH,
            json=DEFAULT_BODY,
            headers={"authorization": "Bearer sk-secret", "x-api-key": "key-secret"},
        )

    assert response.status_code == 200
    assert len(calls) == 1
    assert str(calls[0].url) == f"https://upstream.test{URL_PATH}"

    raw = recording.recording_path(scenario_dir).read_text(encoding="utf-8")
    assert "sk-secret" not in raw
    assert "key-secret" not in raw
    entries = recording.load_recording(recording.recording_path(scenario_dir))
    assert len(entries) == 1
    assert entries[0].operator == "ai"
    assert "qwen-plus" in entries[0].request.body
    assert "你好" in (entries[0].response.body or "")
    assert recording.read_manifest(scenario_dir)["operator"] == "ai"
    events = [item.event for item in __import__("events").read_events(scenario_dir)]
    assert {"EV-01", "EV-02", "EV-03"} <= set(events)
    assert recording.load_live_call_count(scenario_dir) == 1


@pytest.mark.asyncio
async def test_record_rejects_unauthorized_model_without_upstream_call(
    scenario_dir: Path,
) -> None:
    write_auth(scenario_dir)
    transport, calls = _upstream()
    app = proxy.create_app(_config(scenario_dir, "record"), upstream_transport=transport)
    body = {**DEFAULT_BODY, "model": "other-model"}

    async with _client(app) as client:
        response = await client.post(URL_PATH, json=body)

    assert response.status_code == 403
    assert response.json()["error"] == proxy.ERROR_AUTHORIZATION
    assert response.json()["reason"] == "MODEL_NOT_ALLOWED"
    assert calls == []
    entries = recording.load_recording(recording.recording_path(scenario_dir))
    assert entries == []
    events = [item.event for item in __import__("events").read_events(scenario_dir)]
    assert "EV-07" in events


def test_record_requires_operator_and_purpose(scenario_dir: Path) -> None:
    write_auth(scenario_dir)
    with pytest.raises(ValueError):
        proxy.create_app(
            _config(scenario_dir, "record", operator=None), upstream_transport=_upstream()[0]
        )
    with pytest.raises(ValueError):
        proxy.create_app(
            _config(scenario_dir, "record", purpose=None), upstream_transport=_upstream()[0]
        )


@pytest.mark.asyncio
async def test_replay_returns_recorded_response_without_upstream_call(
    scenario_dir: Path,
) -> None:
    write_auth(scenario_dir)
    record_app = proxy.create_app(
        _config(scenario_dir, "record"), upstream_transport=_upstream("历史答复")[0]
    )
    async with _client(record_app) as client:
        await client.post(URL_PATH, json=DEFAULT_BODY)

    replay_app = proxy.create_app(
        _config(scenario_dir, "replay", auth_path=None, operator=None, purpose=None),
        upstream_transport=_fail_transport(),
    )
    async with _client(replay_app) as client:
        response = await client.post(URL_PATH, json=DEFAULT_BODY)

    assert response.status_code == 200
    assert response.json()["choices"][0]["message"]["content"] == "历史答复"


@pytest.mark.asyncio
async def test_replay_preserves_sse_stream_response(scenario_dir: Path) -> None:
    write_auth(scenario_dir)
    sse_body = (
        'data: {"choices":[{"delta":{"content":"你"}}]}\n\n'
        'data: {"choices":[{"delta":{"content":"好"}}]}\n\n'
        "data: [DONE]\n\n"
    )
    record_app = proxy.create_app(
        _config(scenario_dir, "record"),
        upstream_transport=_upstream(sse_body, "text/event-stream")[0],
    )
    stream_body = {**DEFAULT_BODY, "stream": True}
    async with _client(record_app) as client:
        await client.post(URL_PATH, json=stream_body)

    entries = recording.load_recording(recording.recording_path(scenario_dir))
    assert entries[0].response.stream is True
    assert "".join(entries[0].response.chunks) == sse_body or (
        entries[0].response.body == sse_body
    )

    replay_app = proxy.create_app(
        _config(scenario_dir, "replay", auth_path=None, operator=None, purpose=None),
        upstream_transport=_fail_transport(),
    )
    async with _client(replay_app) as client:
        response = await client.post(URL_PATH, json=stream_body)

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")
    assert response.text == sse_body


@pytest.mark.asyncio
async def test_replay_consumes_duplicate_requests_in_recorded_order(
    scenario_dir: Path,
) -> None:
    write_auth(scenario_dir)
    responses = iter(["first", "second"])

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={"id": "c", "choices": [{"message": {"content": next(responses)}}]},
        )

    record_app = proxy.create_app(
        _config(scenario_dir, "record"), upstream_transport=httpx.MockTransport(handler)
    )
    async with _client(record_app) as client:
        await client.post(URL_PATH, json=DEFAULT_BODY)
        await client.post(URL_PATH, json=DEFAULT_BODY)

    replay_app = proxy.create_app(
        _config(scenario_dir, "replay", auth_path=None, operator=None, purpose=None),
        upstream_transport=_fail_transport(),
    )
    async with _client(replay_app) as client:
        first = await client.post(URL_PATH, json=DEFAULT_BODY)
        second = await client.post(URL_PATH, json=DEFAULT_BODY)
        third = await client.post(URL_PATH, json=DEFAULT_BODY)

    assert first.json()["choices"][0]["message"]["content"] == "first"
    assert second.json()["choices"][0]["message"]["content"] == "second"
    assert third.status_code == 502
    assert third.headers[proxy.ERROR_HEADER] == proxy.ERROR_MISSING


@pytest.mark.asyncio
async def test_replay_reports_mismatch_with_diff_and_no_fallback(
    scenario_dir: Path,
) -> None:
    write_auth(scenario_dir)
    record_app = proxy.create_app(
        _config(scenario_dir, "record"), upstream_transport=_upstream("旧答复")[0]
    )
    async with _client(record_app) as client:
        await client.post(URL_PATH, json=DEFAULT_BODY)

    replay_app = proxy.create_app(
        _config(scenario_dir, "replay", auth_path=None, operator=None, purpose=None),
        upstream_transport=_fail_transport(),
    )
    changed = {
        **DEFAULT_BODY,
        "messages": [{"role": "user", "content": "改过的提示词"}],
    }
    async with _client(replay_app) as client:
        response = await client.post(URL_PATH, json=changed)

    assert response.status_code == 502
    assert response.headers[proxy.ERROR_HEADER] == proxy.ERROR_MISMATCH
    payload = response.json()
    assert payload["error"] == proxy.ERROR_REPLAY_MISMATCH
    assert "messages" in json.dumps(payload, ensure_ascii=False)
    events = [item.event for item in __import__("events").read_events(scenario_dir)]
    assert "EV-05" in events


@pytest.mark.asyncio
async def test_replay_reports_missing_request(scenario_dir: Path) -> None:
    replay_app = proxy.create_app(
        _config(scenario_dir, "replay", auth_path=None, operator=None, purpose=None),
        upstream_transport=_fail_transport(),
    )

    async with _client(replay_app) as client:
        response = await client.post(URL_PATH, json=DEFAULT_BODY)

    assert response.status_code == 502
    assert response.headers[proxy.ERROR_HEADER] == proxy.ERROR_MISSING
    payload = response.json()
    assert payload["error"] == proxy.ERROR_REPLAY_MISSING
    assert payload["summary"]["model"] == "qwen-plus"


@pytest.mark.asyncio
async def test_backfill_allows_missing_within_limit_and_rejects_over_limit(
    scenario_dir: Path,
) -> None:
    write_auth(scenario_dir, max_live_calls=2, allow_backfill=True)
    baseline_transport, baseline_calls = _upstream("基线答复")
    record_app = proxy.create_app(
        _config(scenario_dir, "record"),
        upstream_transport=baseline_transport,
    )
    async with _client(record_app) as client:
        await client.post(URL_PATH, json=DEFAULT_BODY)
    assert len(baseline_calls) == 1
    assert recording.load_live_call_count(scenario_dir) == 1

    backfill_transport, backfill_calls = _upstream("补录答复")
    backfill_app = proxy.create_app(
        _config(
            scenario_dir,
            "backfill",
            operator="ai",
            purpose="ai-self-test",
        ),
        upstream_transport=backfill_transport,
    )
    second_body = {
        **DEFAULT_BODY,
        "messages": [{"role": "user", "content": "第二问"}],
    }
    third_body = {
        **DEFAULT_BODY,
        "messages": [{"role": "user", "content": "第三问"}],
    }
    async with _client(backfill_app) as client:
        replayed = await client.post(URL_PATH, json=DEFAULT_BODY)
        backfilled = await client.post(URL_PATH, json=second_body)
        rejected = await client.post(URL_PATH, json=third_body)

    assert replayed.json()["choices"][0]["message"]["content"] == "基线答复"
    assert backfilled.status_code == 200
    assert backfilled.json()["choices"][0]["message"]["content"] == "补录答复"
    assert len(backfill_calls) == 1
    assert rejected.status_code == 403
    assert rejected.json()["reason"] == "LIVE_CALL_LIMIT_EXCEEDED"
    assert recording.load_live_call_count(scenario_dir) == 2
    assert len(recording.load_recording(recording.recording_path(scenario_dir))) == 2
    events = [item.event for item in __import__("events").read_events(scenario_dir)]
    assert "EV-06" in events
    assert "EV-07" in events


@pytest.mark.asyncio
async def test_record_upstream_error_propagates_without_incomplete_recording(
    scenario_dir: Path,
) -> None:
    write_auth(scenario_dir)

    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("upstream down")

    app = proxy.create_app(
        _config(scenario_dir, "record"),
        upstream_transport=httpx.MockTransport(handler),
    )

    async with _client(app) as client:
        response = await client.post(URL_PATH, json=DEFAULT_BODY)

    assert response.status_code in {500, 502, 503}
    assert recording.load_recording(recording.recording_path(scenario_dir)) == []