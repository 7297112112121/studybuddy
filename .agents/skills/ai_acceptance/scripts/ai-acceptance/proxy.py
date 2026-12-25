"""本地录制/回放代理 ASGI 契约（AXY-53）。"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Literal

import httpx
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, Response, StreamingResponse
from pydantic import BaseModel

import events
import fingerprint
import recording
from authorization import (
    OPERATORS,
    PURPOSES,
    Authorization,
    AuthorizationDenied,
    increment_live_call_count,
    load_authorization,
    load_live_call_count,
    validate_live_call,
)

Mode = Literal["record", "replay", "backfill"]

ERROR_HEADER = "x-ai-acceptance-result"
ERROR_MISMATCH = "mismatch"
ERROR_MISSING = "missing"
ERROR_AUTHORIZATION = "AUTHORIZATION_DENIED"
ERROR_REPLAY_MISMATCH = "REPLAY_MISMATCH"
ERROR_REPLAY_MISSING = "REPLAY_MISSING"

_HOP_BY_HOP = frozenset(
    {"connection", "keep-alive", "proxy-authenticate", "proxy-authorization",
     "te", "trailers", "transfer-encoding", "upgrade", "host", "content-length"}
)


class ProxyConfig(BaseModel):
    scenario: str
    mode: Mode
    scenario_dir: Path
    upstream: str = ""
    auth_path: Path | None = None
    operator: str | None = None
    purpose: str | None = None


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _parse_json(body_text: str) -> Any:
    try:
        return json.loads(body_text)
    except (TypeError, ValueError):
        return None


def _model_from_body(body_text: str) -> str:
    parsed = _parse_json(body_text)
    if isinstance(parsed, dict) and isinstance(parsed.get("model"), str):
        return parsed["model"]
    return ""


def _is_stream_request(body_text: str) -> bool:
    parsed = _parse_json(body_text)
    return isinstance(parsed, dict) and parsed.get("stream") is True


def _next_seq(path: Path) -> int:
    entries = recording.load_recording(path)
    if not entries:
        return 1
    return max(entry.seq for entry in entries) + 1


def _record_entry(
    config: ProxyConfig,
    *,
    method: str,
    path: str,
    request_headers: dict[str, str],
    body_text: str,
    content_type: str | None,
    status: int,
    response_headers: dict[str, str],
    response_content_type: str,
    body: str | None,
    chunks: list[str],
    stream: bool,
    operator: str,
) -> None:
    recording_file = recording.recording_path(config.scenario_dir)
    entry = recording.RecordingEntry(
        seq=_next_seq(recording_file),
        fingerprint=fingerprint.request_fingerprint(method, path, body_text),
        request=recording.RecordedRequest(
            method=method.upper(),
            path=path,
            headers=recording.redact_headers(request_headers),
            body=body_text,
            content_type=content_type,
        ),
        response=recording.RecordedResponse(
            status=status,
            headers=recording.redact_headers(response_headers),
            content_type=response_content_type,
            body=body,
            chunks=chunks,
            stream=stream,
        ),
        recorded_at=_now(),
        operator=operator,
    )
    recording.append_recording(recording_file, entry)
    events.append_event(
        config.scenario_dir,
        "EV-02",
        {
            "scenario": config.scenario,
            "seq": entry.seq,
            "fingerprint": entry.fingerprint,
            "operator": operator,
        },
    )
    events.append_event(
        config.scenario_dir,
        "EV-03",
        {
            "scenario": config.scenario,
            "interactions": len(recording.load_recording(recording_file)),
            "operator": operator,
        },
    )
    manifest = recording.read_manifest(config.scenario_dir)
    manifest.update(
        {
            "scenario": config.scenario,
            "operator": operator,
            "mode": config.mode,
            "interaction_count": len(recording.load_recording(recording_file)),
        }
    )
    recording.write_manifest(config.scenario_dir, manifest)


def _prepare_record_like(config: ProxyConfig) -> Authorization:
    if config.mode not in ("record", "backfill"):
        raise ValueError(f"unexpected record-like mode: {config.mode}")
    if config.auth_path is None:
        raise ValueError("auth_path is required for record/backfill mode")
    if config.operator not in OPERATORS:
        raise ValueError("operator must be human or ai")
    if config.purpose not in PURPOSES:
        raise ValueError("purpose must be acceptance or ai-self-test")
    if not config.upstream:
        raise ValueError("upstream is required for record/backfill mode")
    try:
        auth = load_authorization(config.auth_path)
    except (OSError, ValueError) as error:
        raise ValueError(f"invalid authorization: {error}") from error
    if auth.scenario != config.scenario:
        raise ValueError(
            f"authorization scenario {auth.scenario!r} does not match {config.scenario!r}"
        )
    return auth


def create_app(
    config: ProxyConfig,
    *,
    upstream_transport: httpx.AsyncBaseTransport | None = None,
) -> Any:
    """构造代理 ASGI 应用。"""
    scenario_dir = Path(config.scenario_dir)
    auth: Authorization | None = None
    index = recording.RecordingIndex([])

    if config.mode in ("record", "backfill"):
        auth = _prepare_record_like(config)
        scenario_dir.mkdir(parents=True, exist_ok=True)
        manifest = recording.read_manifest(scenario_dir)
        manifest.setdefault("scenario", config.scenario)
        manifest.setdefault("created_at", _now())
        manifest.update(
            {
                "operator": config.operator,
                "mode": config.mode,
                "model_config": auth.model_config,
                "upstream": config.upstream,
            }
        )
        recording.write_manifest(scenario_dir, manifest)
        if config.mode == "record":
            events.append_event(
                scenario_dir,
                "EV-01",
                {
                    "scenario": config.scenario,
                    "operator": config.operator,
                    "mode": config.mode,
                },
            )
    if config.mode in ("replay", "backfill"):
        index = recording.RecordingIndex(
            recording.load_recording(recording.recording_path(scenario_dir))
        )
        if config.mode == "replay" and scenario_dir.exists():
            events.append_event(
                scenario_dir,
                "EV-04",
                {
                    "scenario": config.scenario,
                    "operator": config.operator or "",
                    "mode": config.mode,
                },
            )

    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    app.state.config = config
    app.state.auth = auth
    app.state.index = index
    app.state.upstream_transport = upstream_transport

    def _upstream_client() -> httpx.AsyncClient:
        timeout = httpx.Timeout(connect=10.0, read=None, write=None, pool=None)
        return httpx.AsyncClient(
            transport=upstream_transport,
            timeout=timeout,
            follow_redirects=False,
        )

    def _forward_headers(request: Request) -> dict[str, str]:
        return {
            key: value
            for key, value in request.headers.items()
            if key.lower() not in _HOP_BY_HOP
        }

    async def _live_forward(
        request: Request,
        *,
        method: str,
        path: str,
        body_text: str,
        model: str,
        is_backfill: bool,
        operator: str,
        purpose: str,
    ) -> Response:
        assert auth is not None
        current_count = load_live_call_count(scenario_dir)
        try:
            validate_live_call(
                auth,
                scenario=config.scenario,
                model=model,
                upstream=config.upstream,
                operator=operator,
                purpose=purpose,
                current_count=current_count,
                is_backfill=is_backfill,
            )
        except AuthorizationDenied as denied:
            events.append_event(
                scenario_dir,
                "EV-07",
                {
                    "scenario": config.scenario,
                    "reason": denied.reason,
                    "model": model,
                    "operator": operator,
                    "purpose": purpose,
                    "is_backfill": is_backfill,
                },
            )
            return JSONResponse(
                status_code=403,
                content={"error": ERROR_AUTHORIZATION, "reason": denied.reason},
                headers={ERROR_HEADER: ERROR_AUTHORIZATION},
            )

        query = request.url.query
        url = config.upstream.rstrip("/") + path
        if query:
            url = f"{url}?{query}"
        client = _upstream_client()
        try:
            upstream_request = client.build_request(
                method,
                url,
                headers=_forward_headers(request),
                content=body_text.encode("utf-8"),
            )
            upstream_response = await client.send(upstream_request, stream=True)
        except httpx.HTTPError:
            await client.aclose()
            return JSONResponse(
                status_code=502,
                content={"error": "UPSTREAM_ERROR"},
            )

        new_count = increment_live_call_count(
            scenario_dir,
            model=model,
            operator=operator,
            purpose=purpose,
            is_backfill=is_backfill,
        )
        if is_backfill:
            events.append_event(
                scenario_dir,
                "EV-06",
                {
                    "scenario": config.scenario,
                    "model": model,
                    "operator": operator,
                    "purpose": purpose,
                    "live_call_count": new_count,
                },
            )
        manifest = recording.read_manifest(scenario_dir)
        manifest["live_call_count"] = new_count
        recording.write_manifest(scenario_dir, manifest)

        content_type = upstream_response.headers.get(
            "content-type", "application/json"
        )
        stream_mode = (
            "text/event-stream" in content_type.lower()
            or _is_stream_request(body_text)
        )
        request_headers = dict(request.headers.items())

        async def body_iterator():
            chunks_text: list[str] = []
            try:
                async for chunk in upstream_response.aiter_bytes():
                    if not chunk:
                        continue
                    chunks_text.append(chunk.decode("utf-8", errors="replace"))
                    yield chunk
            finally:
                await upstream_response.aclose()
                await client.aclose()
            full_text = "".join(chunks_text)
            _record_entry(
                config,
                method=method,
                path=path,
                request_headers=request_headers,
                body_text=body_text,
                content_type=request.headers.get("content-type"),
                status=upstream_response.status_code,
                response_headers=dict(upstream_response.headers.items()),
                response_content_type=content_type,
                body=None if stream_mode else full_text,
                chunks=chunks_text if stream_mode else [],
                stream=stream_mode,
                operator=operator,
            )

        return StreamingResponse(
            body_iterator(),
            status_code=upstream_response.status_code,
            media_type=content_type,
        )

    def _recorded_response(entry: recording.RecordingEntry) -> Response:
        if entry.response.stream and entry.response.chunks:
            async def replay_iterator():
                for chunk in entry.response.chunks:
                    yield chunk.encode("utf-8")

            return StreamingResponse(
                replay_iterator(),
                status_code=entry.response.status,
                media_type=entry.response.content_type,
            )
        return Response(
            content=entry.response.body or "",
            status_code=entry.response.status,
            media_type=entry.response.content_type,
        )

    @app.api_route(
        "/{path:path}",
        methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"],
    )
    async def handle(request: Request, path: str) -> Response:
        method = request.method
        full_path = request.url.path
        body_bytes = await request.body()
        body_text = body_bytes.decode("utf-8", errors="replace")
        model = _model_from_body(body_text)

        if config.mode == "record":
            assert config.operator is not None and config.purpose is not None
            return await _live_forward(
                request,
                method=method,
                path=full_path,
                body_text=body_text,
                model=model,
                is_backfill=False,
                operator=config.operator,
                purpose=config.purpose,
            )

        request_fingerprint = fingerprint.request_fingerprint(
            method, full_path, body_text
        )
        entry = app.state.index.take(request_fingerprint)
        if entry is not None:
            events.append_event(
                scenario_dir,
                "EV-05",
                {
                    "scenario": config.scenario,
                    "result": "pass",
                    "fingerprint": request_fingerprint,
                },
            )
            return _recorded_response(entry)

        if config.mode == "backfill":
            assert config.operator is not None and config.purpose is not None
            return await _live_forward(
                request,
                method=method,
                path=full_path,
                body_text=body_text,
                model=model,
                is_backfill=True,
                operator=config.operator,
                purpose=config.purpose,
            )

        unconsumed = app.state.index.unconsumed()
        if unconsumed:
            candidate = unconsumed[0]
            diffs = fingerprint.diff_requests(candidate.request.body, body_text)
            events.append_event(
                scenario_dir,
                "EV-05",
                {
                    "scenario": config.scenario,
                    "result": "mismatch",
                    "fingerprint": request_fingerprint,
                    "diff_count": len(diffs),
                },
            )
            return JSONResponse(
                status_code=502,
                content={
                    "error": ERROR_REPLAY_MISMATCH,
                    "diff": [
                        {
                            "path": item.path,
                            "recorded": item.recorded,
                            "incoming": item.incoming,
                        }
                        for item in diffs
                    ],
                },
                headers={ERROR_HEADER: ERROR_MISMATCH},
            )

        summary = fingerprint.summarize_request(method, full_path, body_text)
        events.append_event(
            scenario_dir,
            "EV-05",
            {
                "scenario": config.scenario,
                "result": "miss",
                "fingerprint": request_fingerprint,
            },
        )
        return JSONResponse(
            status_code=502,
            content={"error": ERROR_REPLAY_MISSING, "summary": summary},
            headers={ERROR_HEADER: ERROR_MISSING},
        )

    return app