"""管家触达域(AXY-30):python 薄编排半边。

wire 契约(Next↔python 服务级,x-service-token 守卫,与 AGENT_SERVICE_TOKEN
同源对齐,对称 next_client.fetch_ok_data_service):
- GET /internal/butler/state?user_id={id} → {agent_id: str|null,
  user_has_agent: bool}——管家定位(平台属主名下按定义名映射)+ 判定
  查询(D-08 单真源=框架存储属主名下 agent)。
- POST /internal/butler/deliver {user_id, session_id, agent_id} →
  {delivered: true}——HintBlock 事实投递(裁决 2/10:载荷代码硬编码,
  无用户输入拼接),deliver_to_inbox + 空闲 wake;投递前核验目标确为
  管家(名字与 id 双匹配,否则 LookupError)。
"""

import os

from fastapi import FastAPI, HTTPException, Request

from agentscope.app._bus_ops import deliver_to_inbox
from agentscope.message import HintBlock

from agent_assembly import PLATFORM_AGENT_DEFINITIONS

# 管家定义名(与装配定义清单同源,definition_key=butler 的名称)
BUTLER_NAME = next(
    definition.name
    for definition in PLATFORM_AGENT_DEFINITIONS
    if definition.definition_key == "butler"
)

# 引导事实(代码硬编码,裁决 2/10):只投结构化事实,话术由管家自主生成;
# 文案初值可调(C-05 相邻,不阻塞链路)。
BUTLER_ONBOARDING_HINT = (
    "用户尚未创建自己的伙伴角色。提醒用户:创建属于自己的伙伴后才能使用"
    "日程安排等个性化能力;当前你只具备查询类工具。"
)

# 服务级令牌(无用户上下文的内网鉴权):与 Next 侧 AGENT_SERVICE_TOKEN 同源。
SERVICE_TOKEN = os.environ.get("AGENT_SERVICE_TOKEN", "")

# 平台级 agent 属主 id(与装配机制同源环境变量)
_PLATFORM_AGENT_OWNER_ID = os.environ.get("PLATFORM_AGENT_OWNER_ID", "")


async def butler_state(
    storage,
    owner_id: str,
    user_id: str,
) -> tuple[str | None, bool]:
    """管家定位 + 属主判定查询,返回 (butler agent id|None,
    用户名下是否有用户级角色)。存储异常原样上抛,调用方按 E-3 保守
    跳过处理。"""

    # 管家定位:平台属主名下按定义名映射(D-08 单真源=框架存储)
    owner_records = await storage.list_agents(owner_id)
    agent_id = next(
        (
            record.id
            for record in owner_records
            if record.data.name == BUTLER_NAME
        ),
        None,
    )

    # 判定查询:属主名下 agent 非空即已创建伙伴(AXY-27 词汇)
    user_records = await storage.list_agents(user_id)
    return agent_id, len(user_records) > 0


async def deliver_hint(
    storage,
    owner_id: str,
    bus,
    user_id: str,
    agent_id: str,
    session_id: str,
) -> None:
    """HintBlock 事实投递:核验 agent_id 确为管家(属主名下名字与 id 双
    匹配,否则 LookupError)后,构造 HintBlock 并 deliver_to_inbox
    (空闲 wake)。"""
    owner_records = await storage.list_agents(owner_id)
    is_butler = any(
        record.id == agent_id and record.data.name == BUTLER_NAME
        for record in owner_records
    )
    if not is_butler:
        raise LookupError(f"投递目标非管家 agent_id={agent_id}")

    hint = HintBlock(hint=BUTLER_ONBOARDING_HINT)
    await deliver_to_inbox(
        bus,
        user_id=user_id,
        session_id=session_id,
        agent_id=agent_id,
        payload=hint.model_dump(),
    )


def _require_service_token(request: Request) -> None:
    """服务级令牌守卫:缺失/空值/不匹配一律 401(与 Next 侧 internal
    端点守卫同语义,fail-closed)。"""
    token = request.headers.get("x-service-token")
    if token is None or token == "" or token != SERVICE_TOKEN:
        raise HTTPException(status_code=401, detail="UNAUTHORIZED")


def register_butler_outreach(
    app: FastAPI,
    *,
    bus,
    storage,
    owner_id: str,
) -> None:
    """注册服务级内网端点(x-service-token 守卫,无会话语义):
    GET /internal/butler/state 与 POST /internal/butler/deliver。"""

    @app.get("/internal/butler/state")
    async def state_endpoint(request: Request, user_id: str = ""):
        _require_service_token(request)
        if user_id == "":
            raise HTTPException(status_code=400, detail="INVALID_INPUT")
        agent_id, user_has_agent = await butler_state(
            storage, owner_id, user_id
        )
        return {"agent_id": agent_id, "user_has_agent": user_has_agent}

    @app.post("/internal/butler/deliver")
    async def deliver_endpoint(request: Request):
        _require_service_token(request)
        try:
            body = await request.json()
        except ValueError:
            raise HTTPException(status_code=400, detail="INVALID_INPUT") from None
        user_id = body.get("user_id", "") if isinstance(body, dict) else ""
        session_id = body.get("session_id", "") if isinstance(body, dict) else ""
        agent_id = body.get("agent_id", "") if isinstance(body, dict) else ""
        if user_id == "" or session_id == "" or agent_id == "":
            raise HTTPException(status_code=400, detail="INVALID_INPUT")
        await deliver_hint(
            storage,
            owner_id,
            bus,
            user_id,
            agent_id,
            session_id,
        )
        return {"delivered": True}
