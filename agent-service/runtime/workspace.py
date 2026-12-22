"""服务端工作空间策略(FIX-16):服务端 CS 架构下工作空间仅承担会话
offload、skills/MCP 分区,不向模型暴露内置工具与工作空间系统提示。"""

import asyncio
import os
import time

from agentscope.app.workspace_manager import WorkspaceManagerBase
from agentscope.tool import ToolBase
from agentscope.workspace import LocalWorkspace


class ServerWorkspace(LocalWorkspace):
    """服务端工作空间:不产出内置工具,不注入工作空间系统提示。"""

    async def list_tools(self) -> list[ToolBase]:
        return []

    async def get_instructions(self) -> str:
        return ""


class ServerWorkspaceManager(WorkspaceManagerBase):
    """本地目录工作空间管理器:按 agent 缓存服务端工作空间。"""

    def __init__(self, basedir: str, *, ttl: float = 3600.0) -> None:
        super().__init__()
        self._basedir = os.path.abspath(basedir)
        self._ttl = ttl
        self._workspaces: dict[str, tuple[ServerWorkspace, float]] = {}
        self._lock = asyncio.Lock()

    async def get_workspace(
        self,
        user_id: str,
        agent_id: str,
        session_id: str,
        workspace_id: str | None = None,
    ) -> ServerWorkspace:
        if not workspace_id:
            workspace_id = await self.assign_workspace_id(
                user_id=user_id,
                agent_id=agent_id,
                session_id=session_id,
            )
        expired: list[ServerWorkspace] = []
        async with self._lock:
            now = time.monotonic()
            expired_ids = [
                cached_id
                for cached_id, (_, accessed) in self._workspaces.items()
                if now - accessed > self._ttl
            ]
            for expired_id in expired_ids:
                expired.append(self._workspaces.pop(expired_id)[0])
            cached = self._workspaces.get(workspace_id)
            if cached is not None:
                self._workspaces[workspace_id] = (cached[0], now)
                workspace = cached[0]
            else:
                workspace = ServerWorkspace(
                    workdir=os.path.join(self._basedir, agent_id),
                    workspace_id=workspace_id,
                )
                await workspace.initialize()
                self._workspaces[workspace_id] = (workspace, now)
        for old_workspace in expired:
            await old_workspace.close()
        return workspace

    async def close(self, workspace_id: str) -> None:
        async with self._lock:
            entry = self._workspaces.pop(workspace_id, None)
        if entry is not None:
            await entry[0].close()

    async def close_all(self) -> None:
        async with self._lock:
            entries = list(self._workspaces.values())
            self._workspaces.clear()
        await asyncio.gather(
            *(workspace.close() for workspace, _ in entries),
        )