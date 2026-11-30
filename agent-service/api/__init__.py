"""python 侧唯一入口：Next→python 端点家族（聊天通道先行，/tools 与
/chat/external-result 随工具接线轮补齐）+ 会话令牌透传（映射在 Next 侧，
本层只搬运不验证）。

启动：uvicorn api:app。
"""

from fastapi import FastAPI

from api.agent_session import SESSIONS
from api.chat import router

app = FastAPI(title="studybuddy-agent-service")
app.include_router(router)


@app.get("/health")
async def health() -> dict[str, int | str]:
    """进程内健康与会话规模：探针与内网排障用，不暴露会话内容。"""
    return {"status": "ok", "sessions": len(SESSIONS)}
