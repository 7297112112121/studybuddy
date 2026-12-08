"""框架存储共享单例:工具工厂凭据就地解析与 app.py 装配共用同一实例,
避免双连接池。URL 与 app.py 同源(AGENT_STORAGE_URL,默认同库)。"""

import os

from agentscope.app.storage import AsyncSQLAlchemyStorage

STORAGE_URL = os.environ.get(
    "AGENT_STORAGE_URL",
    "postgresql+asyncpg://studybuddy:studybuddy@127.0.0.1:5432/studybuddy_agent",
)


def framework_storage() -> AsyncSQLAlchemyStorage:
    """取进程内唯一 AsyncSQLAlchemyStorage 实例(懒建,复用 app.py 装配)。"""
    global _STORAGE
    if _STORAGE is None:
        _STORAGE = AsyncSQLAlchemyStorage(STORAGE_URL)
    return _STORAGE


_STORAGE: AsyncSQLAlchemyStorage | None = None
