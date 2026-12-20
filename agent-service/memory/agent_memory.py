"""agent 长期记忆域（AXY-57）：mem0 客户端单例、记忆中间件装配、≥24h 首轮
固定注入、最近对话时间表与账号清除入口。

设计约束（proposal 1.0 / implementation-design）：
- 内建 Mem0Middleware 以 static_control 承载每轮检索与回复后同步写；
  ≥24h 首条固定注入以内建公开钩子之外的独立中间件承载，只用公共 API；
- 记忆库为独立 PG 库 studybuddy_memory（pgvector），history 本地 SQLite；
- 账号清除入口供注销流程接入，服务令牌守卫。
- 顶层规则：禁止未经开发者同意对外发布反馈数据，强制关闭 mem0 遥测。
"""

from __future__ import annotations

import logging
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, AsyncGenerator, Callable

# 必须在导入 mem0 之前生效：关闭 mem0 OSS 遥测上报（顶层网络安全规则）。
os.environ.setdefault("MEM0_TELEMETRY", "false")

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel

from agentscope.event import ReplyStartEvent
from agentscope.message import AssistantMsg, HintBlock
from agentscope.middleware import Mem0Middleware, MiddlewareBase

logger = logging.getLogger(__name__)

FIRST_TURN_GAP_SECONDS = 24 * 60 * 60
DEFAULT_MEMORY_DATABASE_URL = (
    "postgresql://studybuddy:studybuddy@127.0.0.1:5432/studybuddy_memory"
)
DEFAULT_EMBEDDING_DIMS = 2048
MEMORY_COLLECTION_NAME = "studybuddy_memories"
MEMORY_SECTION_HEADER = "## Relevant memories from past conversations"
MEMORY_SECTION_INTRO = (
    "The following memories about the user may be relevant. "
    "Use them only if they are pertinent to the current request."
)

memory_router = APIRouter(tags=["memory"])

_MEMORY_CLIENT: Any | None = None
_LAST_SEEN_POOL: Any | None = None


class PurgeMemoryRequest(BaseModel):
    """账号记忆清除入参（AXY-57 预留入口，注销流程接入）。"""

    userId: str


def _normalize_dsn(url: str) -> str:
    """统一为 libpq/postgresql:// 形（mem0 pgvector 与 asyncpg 共用）。"""
    return url.replace("postgresql+asyncpg://", "postgresql://", 1)


def _memory_database_url() -> str:
    return _normalize_dsn(
        os.environ.get("AGENT_MEMORY_DATABASE_URL", DEFAULT_MEMORY_DATABASE_URL)
    )


def _history_db_path() -> str:
    configured = os.environ.get("AGENT_MEMORY_HISTORY_PATH")
    path = (
        Path(configured)
        if configured
        else Path(__file__).resolve().parent.parent / ".memory" / "history.db"
    )
    path.parent.mkdir(parents=True, exist_ok=True)
    return str(path)


def _extract_recent_memories(raw: Any, top_k: int) -> list[str]:
    """从 mem0 get_all 响应抽取记忆文本，按 updated_at 倒序取前 top_k。"""
    results = raw.get("results", raw) if isinstance(raw, dict) else raw
    if not isinstance(results, list):
        return []
    items: list[tuple[str, str]] = []
    for item in results:
        if isinstance(item, dict):
            text = item.get("memory") or item.get("text")
            if text:
                items.append((str(item.get("updated_at") or ""), str(text)))
        elif isinstance(item, str):
            items.append(("", item))
    items.sort(key=lambda pair: pair[0], reverse=True)
    return [text for _, text in items[:top_k]]


class FirstTurnMemoryMiddleware(MiddlewareBase):
    """≥24h 首条固定注入：公开 on_reply 钩子 + 公共 HintBlock 注入。"""

    def __init__(
        self,
        *,
        client: Any,
        user_id: str,
        agent_id: str,
        top_k: int = 5,
    ) -> None:
        self._client = client
        self._user_id = user_id
        self._agent_id = agent_id
        self._top_k = top_k

    def _build_memory_message(self, memories: list[str]) -> Any:
        bullets = "\n".join(f"- {memory}" for memory in memories)
        content = (
            f"{MEMORY_SECTION_HEADER}\n"
            f"{MEMORY_SECTION_INTRO}\n"
            f"{bullets}"
        )
        return AssistantMsg(
            name="memory",
            content=[HintBlock(hint=content)],
        )

    async def _recent_memories(self) -> list[str]:
        raw = await self._client.get_all(
            filters={
                "user_id": self._user_id,
                "agent_id": self._agent_id,
            },
            top_k=self._top_k,
        )
        return _extract_recent_memories(raw, self._top_k)

    async def on_reply(
        self,
        agent: Any,
        input_kwargs: dict,
        next_handler: Callable[..., AsyncGenerator],
    ) -> AsyncGenerator:
        try:
            first_turn = await is_first_turn(self._user_id, self._agent_id)
        except Exception as error:  # noqa: BLE001
            logger.warning(
                "agent_memory first-turn check failed user_id=%s agent_id=%s: %s",
                self._user_id,
                self._agent_id,
                error,
            )
            first_turn = False

        memories: list[str] = []
        if first_turn:
            try:
                memories = await self._recent_memories()
            except Exception as error:  # noqa: BLE001
                logger.warning(
                    "agent_memory first-turn get_all failed user_id=%s agent_id=%s: %s",
                    self._user_id,
                    self._agent_id,
                    error,
                )
                memories = []

        injected = False
        try:
            async for item in next_handler(**input_kwargs):
                if (
                    not injected
                    and memories
                    and isinstance(item, ReplyStartEvent)
                ):
                    agent.state.context.append(
                        self._build_memory_message(memories)
                    )
                    injected = True
                    logger.info(
                        "agent_memory first-turn injected user_id=%s agent_id=%s count=%d",
                        self._user_id,
                        self._agent_id,
                        len(memories),
                    )
                yield item
        finally:
            try:
                await touch_last_seen(self._user_id, self._agent_id)
            except Exception as error:  # noqa: BLE001
                logger.warning(
                    "agent_memory last_seen update failed user_id=%s agent_id=%s: %s",
                    self._user_id,
                    self._agent_id,
                    error,
                )


def get_memory_client() -> Any | None:
    """模块级懒单例 mem0 AsyncMemory（env 配置：记忆库 DSN、DeepSeek、
    智谱 Embedding-3、本地 SQLite history）。"""
    global _MEMORY_CLIENT
    if _MEMORY_CLIENT is not None:
        return _MEMORY_CLIENT

    deepseek_api_key = os.environ.get("DEEPSEEK_API_KEY", "")
    zhipu_api_key = os.environ.get("ZHIPU_API_KEY", "")
    if not deepseek_api_key or not zhipu_api_key:
        raise RuntimeError(
            "DEEPSEEK_API_KEY and ZHIPU_API_KEY are required for agent memory"
        )
    embedding_dims = int(
        os.environ.get("AGENT_MEMORY_EMBEDDING_DIMS", str(DEFAULT_EMBEDDING_DIMS))
    )
    config = {
        "vector_store": {
            "provider": "pgvector",
            "config": {
                "connection_string": _memory_database_url(),
                "collection_name": MEMORY_COLLECTION_NAME,
                "embedding_model_dims": embedding_dims,
                "hnsw": True,
            },
        },
        "llm": {
            "provider": "deepseek",
            "config": {
                "model": os.environ.get(
                    "AGENT_MEMORY_LLM_MODEL", "deepseek-chat"
                ),
                "api_key": deepseek_api_key,
            },
        },
        "embedder": {
            "provider": "openai",
            "config": {
                "model": os.environ.get(
                    "AGENT_MEMORY_EMBEDDING_MODEL", "embedding-3"
                ),
                "api_key": zhipu_api_key,
                "openai_base_url": os.environ.get(
                    "ZHIPU_API_BASE",
                    "https://open.bigmodel.cn/api/paas/v4",
                ),
                "embedding_dims": embedding_dims,
            },
        },
        "history_db_path": _history_db_path(),
    }

    from mem0 import AsyncMemory

    client = AsyncMemory.from_config(config)
    _MEMORY_CLIENT = client
    return client


def build_memory_middlewares(*, user_id: str, agent_id: str) -> list:
    """开启记忆时返回 [内建 Mem0Middleware(static_control), 首轮中间件]。"""
    client = get_memory_client()
    if client is None:
        raise RuntimeError("agent memory client unavailable")
    builtin = Mem0Middleware(
        user_id=user_id,
        agent_id=agent_id,
        client=client,
        mode="static_control",
        top_k=5,
        await_write=True,
        scope_search_by_agent=True,
    )
    first_turn = FirstTurnMemoryMiddleware(
        client=client,
        user_id=user_id,
        agent_id=agent_id,
        top_k=5,
    )
    return [builtin, first_turn]


def is_gap_elapsed(
    last_dialogue_at: datetime | None,
    now: datetime,
) -> bool:
    """纯函数：无记录或距上次对话 ≥24h 判定（>= 边界为真）。"""
    if last_dialogue_at is None:
        return True
    if last_dialogue_at.tzinfo is None:
        last_dialogue_at = last_dialogue_at.replace(tzinfo=timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    return (
        now - last_dialogue_at
    ).total_seconds() >= FIRST_TURN_GAP_SECONDS


async def _get_last_seen_pool() -> Any:
    """最近对话时间表连接池（记忆库独立 PG，表懒建）。"""
    global _LAST_SEEN_POOL
    if _LAST_SEEN_POOL is None:
        import asyncpg

        pool = await asyncpg.create_pool(
            dsn=_memory_database_url(), min_size=1, max_size=5
        )
        async with pool.acquire() as connection:
            await connection.execute(
                """
                CREATE TABLE IF NOT EXISTS agent_memory_last_seen (
                    user_id text NOT NULL,
                    agent_id text NOT NULL,
                    last_dialogue_at timestamptz NOT NULL,
                    PRIMARY KEY (user_id, agent_id)
                )
                """
            )
        _LAST_SEEN_POOL = pool
    return _LAST_SEEN_POOL


async def is_first_turn(
    user_id: str,
    agent_id: str,
    *,
    now: datetime | None = None,
) -> bool:
    """距该 (user, agent) 上次对话 ≥24h（或无记录）判定。"""
    current = now or datetime.now(timezone.utc)
    pool = await _get_last_seen_pool()
    async with pool.acquire() as connection:
        row = await connection.fetchrow(
            "SELECT last_dialogue_at FROM agent_memory_last_seen "
            "WHERE user_id = $1 AND agent_id = $2",
            user_id,
            agent_id,
        )
    last_dialogue_at = row["last_dialogue_at"] if row else None
    return is_gap_elapsed(last_dialogue_at, current)


async def touch_last_seen(
    user_id: str,
    agent_id: str,
    *,
    now: datetime | None = None,
) -> None:
    """更新该 (user, agent) 最近对话时间（幂等 upsert）。"""
    current = now or datetime.now(timezone.utc)
    pool = await _get_last_seen_pool()
    async with pool.acquire() as connection:
        await connection.execute(
            "INSERT INTO agent_memory_last_seen "
            "(user_id, agent_id, last_dialogue_at) VALUES ($1, $2, $3) "
            "ON CONFLICT (user_id, agent_id) DO UPDATE "
            "SET last_dialogue_at = EXCLUDED.last_dialogue_at",
            user_id,
            agent_id,
            current,
        )


async def clear_last_seen(user_id: str) -> None:
    """清除账号全部最近对话时间记录（幂等）。"""
    pool = await _get_last_seen_pool()
    async with pool.acquire() as connection:
        await connection.execute(
            "DELETE FROM agent_memory_last_seen WHERE user_id = $1",
            user_id,
        )


async def purge_user_memory(user_id: str) -> None:
    """按账号清除全部 agent 记忆与最近对话时间记录。"""
    client = get_memory_client()
    if client is None:
        raise RuntimeError("agent memory client unavailable")
    await client.delete_all(user_id=user_id)
    await clear_last_seen(user_id)


@memory_router.post("/internal/memory/purge")
async def purge_memory_endpoint(
    request: PurgeMemoryRequest,
    x_service_token: str = Header(default=""),
) -> dict:
    """账号记忆清除入口：服务令牌守卫 + 清除 + 失败归一。"""
    expected_token = os.environ.get("AGENT_SERVICE_TOKEN", "")
    if not expected_token or x_service_token != expected_token:
        raise HTTPException(status_code=401, detail="UNAUTHORIZED")
    if not request.userId.strip():
        raise HTTPException(status_code=422, detail="INVALID_INPUT")
    try:
        await purge_user_memory(request.userId)
    except Exception as error:  # noqa: BLE001
        logger.warning(
            "agent_memory purge failed user_id=%s: %s", request.userId, error
        )
        raise HTTPException(status_code=503, detail="PURGE_FAILED") from None
    return {"ok": True}