"""模型调用快照异步上报队列：有界内存队列、后台发送、失败丢弃并留痕。

提交不阻塞模型调用；发送失败或队列满只写服务端日志（只含调用标识，
不含快照内容），不向采集调用方抛出。
"""

from __future__ import annotations

import asyncio
import logging
from contextlib import suppress
from typing import Any, Awaitable, Callable

logger = logging.getLogger(__name__)

_DEFAULT_REPORTER: "ModelCallReporter | None" = None


def get_reporter() -> "ModelCallReporter":
    """进程内共享上报器：后台发送经 Next 内部写端点适配器。"""
    global _DEFAULT_REPORTER
    if _DEFAULT_REPORTER is None:
        from adapters.observability import post_model_call_snapshot

        _DEFAULT_REPORTER = ModelCallReporter(post_model_call_snapshot)
    return _DEFAULT_REPORTER


class ModelCallReporter:
    """有界异步上报器；提交不阻塞模型调用，发送失败不得向上抛错。"""

    def __init__(
        self,
        send: Callable[[dict[str, Any]], Awaitable[bool]],
        *,
        capacity: int = 256,
    ) -> None:
        self._send = send
        self._capacity = capacity
        self._queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=capacity)
        self._worker: asyncio.Task[None] | None = None

    def _ensure_worker(self) -> None:
        if self._worker is None or self._worker.done():
            self._worker = asyncio.create_task(self._run())

    async def _run(self) -> None:
        while True:
            snapshot = await self._queue.get()
            try:
                delivered = await self._send(snapshot)
                if not delivered:
                    logger.warning(
                        "模型调用快照上报被拒收，已丢弃 call_id=%s",
                        snapshot.get("callId", ""),
                    )
            except Exception:  # noqa: BLE001
                logger.warning(
                    "模型调用快照上报失败，已丢弃 call_id=%s",
                    snapshot.get("callId", ""),
                    exc_info=True,
                )
            finally:
                self._queue.task_done()

    def submit(self, snapshot: dict[str, Any]) -> bool:
        """非阻塞提交快照；队列满或不在事件循环时返回 False（丢弃并留痕）。"""
        try:
            asyncio.get_running_loop()
            self._queue.put_nowait(snapshot)
        except asyncio.QueueFull:
            logger.warning(
                "模型调用快照上报队列已满，已丢弃 call_id=%s",
                snapshot.get("callId", ""),
            )
            return False
        except RuntimeError:
            logger.warning(
                "模型调用快照上报不在事件循环上下文，已丢弃 call_id=%s",
                snapshot.get("callId", ""),
            )
            return False
        self._ensure_worker()
        return True

    async def drain(self) -> None:
        """等待已提交快照发送完成；发送失败只留痕不抛出。"""
        await self._queue.join()
        worker = self._worker
        self._worker = None
        if worker is not None:
            worker.cancel()
            with suppress(asyncio.CancelledError):
                await worker