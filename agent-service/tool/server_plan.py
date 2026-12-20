"""服务端计划工具：查询与写（创建/计划内新建/收纳/重命名/移出/删除
两段式，AXY-41）。形态逐字对齐 tool/server_calendar.py（日程CRUD 同构）：
凭据经会话闭包注入；写成功回执变更摘要 JSON 入 ToolChunk.content（文本）
+ 事件载荷入 ToolChunk.metadata（events.plan.PLAN_CHANGED_EVENT 键）交
事件桥中间件发布；删除两段式永不裸删（BR-5）。

删除确认卡片载荷经 metadata（PLAN_DELETE_CONFIRM_EVENT 键）发布，值形
对齐 Next 侧 src/share/ai/plan-events.ts 契约（{requestId, planId,
planName}）；变更载荷 {action, planId, entryId(可空)}。
"""

import json
import logging

from agentscope.message import TextBlock, ToolResultState
from agentscope.permission import PermissionBehavior, PermissionDecision
from agentscope.tool import FunctionTool, ToolChunk

from events.plan import (
    PLAN_CHANGED_EVENT,
    PLAN_DELETE_CONFIRM_EVENT,
)

from adapters.plan import (
    collect_plan_entry,
    create_plan,
    create_plan_entry,
    delete_plan,
    get_plan_entries,
    list_plans,
    list_unplanned_entries,
    remove_plan_entry,
    rename_plan,
    request_delete_confirm,
)
from adapters.next_client import InternalApiError

logger = logging.getLogger(__name__)


def create_plan_query_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：计划查询工具（三类读：plans/entries/unplanned；只读放行）。"""

    async def plan_query(kind: str, planId: str | None = None) -> ToolChunk:
        """查询计划数据：kind=plans 读计划清单；kind=entries 读指定计划
        线性视图（需 planId）；kind=unplanned 读本人无计划日程。

        Args:
            kind: 查询类别，"plans" | "entries" | "unplanned"。
            planId: 目标计划 id（kind=entries 时必填）。
        """
        if kind not in ("plans", "entries", "unplanned") or (
            kind == "entries" and not planId
        ):
            return ToolChunk(
                content=[TextBlock(text="计划查询失败：入参非法。")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        try:
            if kind == "plans":
                data = await list_plans(credential.get("cookie", ""))
            elif kind == "entries":
                data = await get_plan_entries(planId, credential.get("cookie", ""))
            else:
                data = await list_unplanned_entries(credential.get("cookie", ""))
        except InternalApiError as error:
            logger.error(
                "计划查询失败 kind=%s planId=%s user_id=%s code=%s",
                kind,
                planId,
                credential.get("user_id", ""),
                error.code,
            )
            return ToolChunk(
                content=[TextBlock(text=f"计划查询失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        return ToolChunk(
            content=[TextBlock(text=json.dumps(data, ensure_ascii=False))],
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        plan_query,
        is_read_only=True,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="只读计划查询，无需确认。",
        ),
    )


def create_plan_create_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：创建计划工具（计划CRUD工具组成员；写成功回执 created）。"""

    async def plan_create_tool(name: str) -> ToolChunk:
        """为用户创建计划。

        Args:
            name: 计划名称（必填，不超过 50 字）。
        """
        try:
            plans = await create_plan(
                {"name": name},
                credential.get("cookie", ""),
            )
        except ValueError:
            return ToolChunk(
                content=[TextBlock(text="计划创建失败：入参非法。")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        except InternalApiError as error:
            logger.error(
                "计划创建失败 user_id=%s code=%s name=%s",
                credential.get("user_id", ""),
                error.code,
                name,
            )
            return ToolChunk(
                content=[TextBlock(text=f"计划创建失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        plan_id = ""
        if plans and isinstance(plans[0], dict):
            plan_id = str(plans[0].get("id", ""))
        if not plan_id:
            return ToolChunk(
                content=[TextBlock(text="计划创建失败：LOAD_FAILED")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        logger.info(
            "计划已创建 planId=%s user_id=%s session_id=%s name=%s",
            plan_id,
            credential.get("user_id", ""),
            credential.get("session_id", ""),
            name,
        )
        return ToolChunk(
            content=[
                TextBlock(
                    text=json.dumps(
                        {"action": "created", "planId": plan_id, "entryId": None},
                        ensure_ascii=False,
                    )
                ),
            ],
            # 事件载荷经 metadata 交由计划事件桥中间件发布(会话事件流)
            metadata={
                PLAN_CHANGED_EVENT: {
                    "action": "created",
                    "planId": plan_id,
                    "entryId": None,
                },
            },
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        plan_create_tool,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="内部计划创建工具，无需确认。",
        ),
    )


def create_plan_create_entry_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：计划内新建日程工具（完整日程字段，归属指定计划）。"""

    async def plan_create_entry_tool(
        planId: str,
        date: str,
        title: str,
        startTime: str | None = None,
        endTime: str | None = None,
    ) -> ToolChunk:
        """在指定计划内新建日程；字段口径与页面表单一致（标题必填、
        时间可空、结束晚于开始，起止为完整日期时间可跨日）。

        Args:
            planId: 目标计划 id。
            date: 日程所属日期，格式 "YYYY-MM-DD"；带时间日程以开始日期为准。
            title: 事项标题（必填，不超过 50 字）。
            startTime: 开始时间 "YYYY-MM-DDTHH:MM"，可空；与 endTime 同空或同非空。
            endTime: 结束时间 "YYYY-MM-DDTHH:MM"，可空且须晚于开始时间。
        """
        try:
            entries = await create_plan_entry(
                planId,
                {
                    "date": date,
                    "title": title,
                    "content": None,
                    "startTime": startTime,
                    "endTime": endTime,
                },
                credential.get("cookie", ""),
            )
        except ValueError:
            return ToolChunk(
                content=[TextBlock(text="日程收纳失败：入参非法。")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        except InternalApiError as error:
            logger.error(
                "日程收纳失败 planId=%s user_id=%s code=%s title=%s",
                planId,
                credential.get("user_id", ""),
                error.code,
                title,
            )
            return ToolChunk(
                content=[TextBlock(text=f"日程收纳失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        entry_id = ""
        if entries and isinstance(entries[0], dict):
            entry_id = str(entries[0].get("id", ""))
        if not entry_id:
            return ToolChunk(
                content=[TextBlock(text="日程收纳失败：LOAD_FAILED")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        logger.info(
            "日程已收纳进计划 planId=%s entryId=%s user_id=%s session_id=%s date=%s",
            planId,
            entry_id,
            credential.get("user_id", ""),
            credential.get("session_id", ""),
            date,
        )
        return ToolChunk(
            content=[
                TextBlock(
                    text=json.dumps(
                        {
                            "action": "collected",
                            "planId": planId,
                            "entryId": entry_id,
                        },
                        ensure_ascii=False,
                    )
                ),
            ],
            # 事件载荷经 metadata 交由计划事件桥中间件发布(会话事件流)
            metadata={
                PLAN_CHANGED_EVENT: {
                    "action": "collected",
                    "planId": planId,
                    "entryId": entry_id,
                },
            },
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        plan_create_entry_tool,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="内部计划日程新增工具，无需确认。",
        ),
    )


def create_plan_collect_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：收纳工具（本人无计划日程收进本人计划）。"""

    async def plan_collect_tool(planId: str, entryId: str) -> ToolChunk:
        """把用户指定的无计划日程收进指定计划。

        Args:
            planId: 目标计划 id。
            entryId: 目标日程 id（须为本人无计划日程）。
        """
        try:
            await collect_plan_entry(
                planId, entryId, credential.get("cookie", "")
            )
        except ValueError:
            return ToolChunk(
                content=[TextBlock(text="日程收纳失败：入参非法。")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        except InternalApiError as error:
            logger.error(
                "日程收纳失败 planId=%s entryId=%s user_id=%s code=%s",
                planId,
                entryId,
                credential.get("user_id", ""),
                error.code,
            )
            return ToolChunk(
                content=[TextBlock(text=f"日程收纳失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        logger.info(
            "日程已收纳进计划 planId=%s entryId=%s user_id=%s session_id=%s",
            planId,
            entryId,
            credential.get("user_id", ""),
            credential.get("session_id", ""),
        )
        return ToolChunk(
            content=[
                TextBlock(
                    text=json.dumps(
                        {
                            "action": "collected",
                            "planId": planId,
                            "entryId": entryId,
                        },
                        ensure_ascii=False,
                    )
                ),
            ],
            # 事件载荷经 metadata 交由计划事件桥中间件发布(会话事件流)
            metadata={
                PLAN_CHANGED_EVENT: {
                    "action": "collected",
                    "planId": planId,
                    "entryId": entryId,
                },
            },
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        plan_collect_tool,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="内部计划日程收纳工具，无需确认。",
        ),
    )


def create_plan_rename_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：重命名计划工具（写成功回执 updated）。"""

    async def plan_rename_tool(planId: str, name: str) -> ToolChunk:
        """重命名用户指定的计划。

        Args:
            planId: 目标计划 id。
            name: 新计划名称（必填，不超过 50 字）。
        """
        try:
            await rename_plan(
                planId,
                {"name": name},
                credential.get("cookie", ""),
            )
        except ValueError:
            return ToolChunk(
                content=[TextBlock(text="计划修改失败：入参非法。")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        except InternalApiError as error:
            logger.error(
                "计划修改失败 planId=%s user_id=%s code=%s name=%s",
                planId,
                credential.get("user_id", ""),
                error.code,
                name,
            )
            return ToolChunk(
                content=[TextBlock(text=f"计划修改失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        logger.info(
            "计划已更新 planId=%s user_id=%s session_id=%s name=%s",
            planId,
            credential.get("user_id", ""),
            credential.get("session_id", ""),
            name,
        )
        return ToolChunk(
            content=[
                TextBlock(
                    text=json.dumps(
                        {"action": "updated", "planId": planId, "entryId": None},
                        ensure_ascii=False,
                    )
                ),
            ],
            # 事件载荷经 metadata 交由计划事件桥中间件发布(会话事件流)
            metadata={
                PLAN_CHANGED_EVENT: {
                    "action": "updated",
                    "planId": planId,
                    "entryId": None,
                },
            },
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        plan_rename_tool,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="内部计划重命名工具，无需确认。",
        ),
    )


def create_plan_remove_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：移出工具（日程移出计划回无计划态，日程自身不删）。"""

    async def plan_remove_tool(planId: str, entryId: str) -> ToolChunk:
        """把用户指定日程移出指定计划（日程本身保留）。

        Args:
            planId: 目标计划 id。
            entryId: 目标日程 id。
        """
        try:
            await remove_plan_entry(
                planId, entryId, credential.get("cookie", "")
            )
        except ValueError:
            return ToolChunk(
                content=[TextBlock(text="日程移出失败：入参非法。")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        except InternalApiError as error:
            logger.error(
                "日程移出失败 planId=%s entryId=%s user_id=%s code=%s",
                planId,
                entryId,
                credential.get("user_id", ""),
                error.code,
            )
            return ToolChunk(
                content=[TextBlock(text=f"日程移出失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        logger.info(
            "日程已移出计划 planId=%s entryId=%s user_id=%s session_id=%s",
            planId,
            entryId,
            credential.get("user_id", ""),
            credential.get("session_id", ""),
        )
        return ToolChunk(
            content=[
                TextBlock(
                    text=json.dumps(
                        {
                            "action": "removed",
                            "planId": planId,
                            "entryId": entryId,
                        },
                        ensure_ascii=False,
                    )
                ),
            ],
            # 事件载荷经 metadata 交由计划事件桥中间件发布(会话事件流)
            metadata={
                PLAN_CHANGED_EVENT: {
                    "action": "removed",
                    "planId": planId,
                    "entryId": entryId,
                },
            },
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        plan_remove_tool,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="内部计划日程移出工具，无需确认。",
        ),
    )


def create_plan_delete_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：删除计划工具（计划CRUD工具组成员；两段式:发起段建确认
    请求,执行段携确认 id 删除,永不裸删；删除计划不清日程）。"""

    async def plan_delete_tool(
        planId: str,
        confirmRequestId: str | None = None,
    ) -> ToolChunk:
        """删除用户指定的计划；删除前必须经用户确认；成员日程不被删除。

        Args:
            planId: 目标计划 id。
            confirmRequestId: 确认请求 id（发起段返回；未经用户确认不得
                携带执行段语义）。
        """
        if not confirmRequestId:
            # 发起段：建确认请求等待用户确认,不调删除端点（BR-5 永不裸删）。
            try:
                receipt = await request_delete_confirm(
                    planId, credential.get("user_id", "")
                )
            except ValueError:
                return ToolChunk(
                    content=[TextBlock(text="计划删除失败：入参非法。")],
                    state=ToolResultState.ERROR,
                    is_last=True,
                )
            except InternalApiError as error:
                logger.error(
                    "删除确认请求创建失败 planId=%s user_id=%s code=%s",
                    planId,
                    credential.get("user_id", ""),
                    error.code,
                )
                return ToolChunk(
                    content=[TextBlock(text=f"计划删除失败：{error.code}")],
                    state=ToolResultState.ERROR,
                    is_last=True,
                )
            if isinstance(receipt, list):
                receipt = receipt[0] if receipt else {}
            request_id = str(receipt.get("requestId", ""))
            plan_name = str(receipt.get("planName", ""))
            logger.info(
                "删除确认请求已创建 requestId=%s planId=%s user_id=%s",
                request_id,
                planId,
                credential.get("user_id", ""),
            )
            return ToolChunk(
                content=[
                    TextBlock(
                        text=(
                            f"删除确认请求已创建（requestId：{request_id}），"
                            "等待用户确认；用户确认后请携 confirmRequestId "
                            "再次调用以执行删除。"
                        )
                    ),
                ],
                # 确认卡片载荷经 metadata 交由计划事件桥中间件发布
                metadata={
                    PLAN_DELETE_CONFIRM_EVENT: {
                        "requestId": request_id,
                        "planId": planId,
                        "planName": plan_name,
                    },
                },
                state=ToolResultState.RUNNING,
                is_last=True,
            )
        # 执行段：携确认请求 id 调删除端点。
        try:
            await delete_plan(
                planId, confirmRequestId, credential.get("cookie", "")
            )
        except ValueError:
            return ToolChunk(
                content=[TextBlock(text="计划删除失败：入参非法。")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        except InternalApiError as error:
            logger.error(
                "计划删除失败 planId=%s user_id=%s code=%s",
                planId,
                credential.get("user_id", ""),
                error.code,
            )
            return ToolChunk(
                content=[TextBlock(text=f"计划删除失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        logger.info(
            "计划已删除 planId=%s user_id=%s session_id=%s",
            planId,
            credential.get("user_id", ""),
            credential.get("session_id", ""),
        )
        return ToolChunk(
            content=[
                TextBlock(
                    text=json.dumps(
                        {"action": "deleted", "planId": planId, "entryId": None},
                        ensure_ascii=False,
                    )
                ),
            ],
            # 事件载荷经 metadata 交由计划事件桥中间件发布(会话事件流)
            metadata={
                PLAN_CHANGED_EVENT: {
                    "action": "deleted",
                    "planId": planId,
                    "entryId": None,
                },
            },
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        plan_delete_tool,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="内部计划删除工具：删除确认由工具两段式流程守护，无需额外确认。",
        ),
    )
