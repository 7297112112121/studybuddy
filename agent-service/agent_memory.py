"""agent 长期记忆域（AXY-57）：mem0 客户端单例、记忆中间件装配、≥24h 首轮
固定注入、最近对话时间表与账号清除入口。

设计约束（proposal 1.0 / implementation-design）：
- 内建 Mem0Middleware 以 static_control 承载每轮检索与回复后同步写；
  ≥24h 首条固定注入以内建公开钩子之外的独立中间件承载，只用公共 API；
- 记忆库为独立 PG 库 studybuddy_memory（pgvector），history 本地 SQLite；
- 账号清除入口供注销流程接入，服务令牌守卫。
"""

from __future__ import annotations

from datetime import datetime
from typing import Any, AsyncGenerator, Callable

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel

from agentscope.middleware import MiddlewareBase

FIRST_TURN_GAP_SECONDS = 24 * 60 * 60

memory_router = APIRouter(tags=["memory"])


class PurgeMemoryRequest(BaseModel):
    """账号记忆清除入参（AXY-57 预留入口，注销流程接入）。"""

    userId: str


class FirstTurnMemoryMiddleware(MiddlewareBase):
    """≥24h 首条固定注入：公开 on_reply 钩子 + 公共 HintBlock 注入。

    TODO(AXY-57):实现首轮判定、get_all 注入与最近对话时间更新
    （plan_and_implement）。
    """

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

    async def on_reply(
        self,
        agent: Any,
        input_kwargs: dict,
        next_handler: Callable[..., AsyncGenerator],
    ) -> AsyncGenerator:
        async for item in next_handler(**input_kwargs):
            yield item


def get_memory_client() -> Any | None:
    """模块级懒单例 mem0 AsyncMemory（env 配置：记忆库 DSN、DeepSeek、
    智谱 Embedding-3、本地 SQLite history）。

    TODO(AXY-57):实现客户端构造与配置校验（plan_and_implement）。
    """
    return None


def build_memory_middlewares(*, user_id: str, agent_id: str) -> list:
    """开启记忆时返回 [内建 Mem0Middleware(static_control), 首轮中间件]。

    TODO(AXY-57):实现中间件装配（plan_and_implement）。
    """
    return []


def is_gap_elapsed(
    last_dialogue_at: datetime | None,
    now: datetime,
) -> bool:
    """纯函数：无记录或距上次对话 ≥24h 判定（>= 边界为真）。

    TODO(AXY-57):实现间隔判定（plan_and_implement）。
    """
    return False


async def is_first_turn(
    user_id: str,
    agent_id: str,
    *,
    now: datetime | None = None,
) -> bool:
    """距该 (user, agent) 上次对话 ≥24h（或无记录）判定。

    TODO(AXY-57):实现最近对话时间读取与判定（plan_and_implement）。
    """
    return False


async def touch_last_seen(
    user_id: str,
    agent_id: str,
    *,
    now: datetime | None = None,
) -> None:
    """更新该 (user, agent) 最近对话时间（幂等 upsert）。

    TODO(AXY-57):实现落库（plan_and_implement）。
    """
    return None


async def clear_last_seen(user_id: str) -> None:
    """清除账号全部最近对话时间记录（幂等）。

    TODO(AXY-57):实现清理（plan_and_implement）。
    """
    return None


async def purge_user_memory(user_id: str) -> None:
    """按账号清除全部 agent 记忆与最近对话时间记录。

    TODO(AXY-57):实现 mem0 delete_all 与本地记录清理（plan_and_implement）。
    """
    return None


@memory_router.post("/internal/memory/purge")
async def purge_memory_endpoint(
    request: PurgeMemoryRequest,
    x_service_token: str = Header(default=""),
) -> dict:
    """账号记忆清除入口：服务令牌守卫 + 清除 + 失败归一。

    TODO(AXY-57):实现服务令牌校验与清除编排（plan_and_implement）。
    """
    raise HTTPException(status_code=501, detail="NOT_IMPLEMENTED")