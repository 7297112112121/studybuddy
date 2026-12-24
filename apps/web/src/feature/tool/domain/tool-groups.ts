/**
 * 工具组派生域:平台工具清单 → 工具组视图的纯派生(组行 = 同组成员共享
 * 组键;组内启停恒一致,enabled 取成员一致值)。组成员以组行呈现,不可
 * 单勾(BR-5);组展示名经值域映射(组真源在库 toolGroupKey,展示名属
 * 呈现词汇)。
 */
import {
  TOOL_GROUP_CALENDAR_CRUD,
  TOOL_GROUP_WEB_SEARCH,
  type AdminToolGroupView,
  type AdminToolView,
} from "@/feature/tool/validation";

/** 组展示名映射:新组随工具行种子在此登记展示词汇(中文业务命名,
 *  不出现 CRUD 等技术术语)。 */
const TOOL_GROUP_DISPLAY_NAMES: Record<string, string> = {
  [TOOL_GROUP_CALENDAR_CRUD]: "日程管理",
  plan_crud: "计划管理",
  classroom_crud: "课堂代码管理",
  question_bank: "题库管理",
  [TOOL_GROUP_WEB_SEARCH]: "联网搜索",
};

/** 组展示名取值(服务端组视图与前端派生共用同一词汇)。 */
export function toolGroupDisplayName(groupKey: string): string {
  return TOOL_GROUP_DISPLAY_NAMES[groupKey] ?? groupKey;
}

/** 平台工具清单 → 组视图清单(按组键聚合;无成员工具的孤儿组键不出)。 */
export function deriveToolGroups(tools: AdminToolView[]): AdminToolGroupView[] {
  const byKey = new Map<string, AdminToolView[]>();
  for (const tool of tools) {
    if (tool.toolGroupKey === null) continue;
    const members = byKey.get(tool.toolGroupKey) ?? [];
    members.push(tool);
    byKey.set(tool.toolGroupKey, members);
  }
  return [...byKey.entries()].map(([groupKey, members]) => ({
    groupKey,
    name: toolGroupDisplayName(groupKey),
    memberToolIds: members.map((member) => member.id),
    // 组内启停恒一致(INV-C),成员一致值即组值
    enabled: members.every((member) => member.enabled),
  }));
}

/** agent 选中态 → 组选中态:全部成员被选中即组选中(整组语义)。 */
export function deriveSelectedGroupKeys(
  groups: AdminToolGroupView[],
  selectedToolIds: ReadonlySet<string>,
): Set<string> {
  return new Set(
    groups
      .filter((group) =>
        group.memberToolIds.every((id) => selectedToolIds.has(id)),
      )
      .map((group) => group.groupKey),
  );
}
