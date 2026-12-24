/**
 * MCP 工具注册表契约(ITEM-4,D-01/D-04):声明式工具面单一真源。
 * 条目域 5 工具 + 编号域 6 工具;参数 schema 复用两域 zod(R-01 校验单一真源),
 * handler 直调应用层用例,禁止绕过 service 层。
 */
import { z } from "zod";

import {
  createEntry,
  deleteEntry,
  getEntry,
  listEntries,
  saveEntry,
} from "@/feature/content";
import {
  createNumberingType,
  deleteNumberingType,
  issueNumber,
  listIssuedNumbers,
  listNumberingTypes,
  updateNumberingBaseline,
} from "@/feature/numbering";
import {
  entryCreateInputSchema,
  entryListInputSchema,
  entrySaveInputSchema,
} from "@/feature/content/validation";
import {
  numberingBaselineUpdateInputSchema,
  numberingTypeCreateInputSchema,
} from "@/feature/numbering/validation";

/** 工具成功产出:文本提示 + 可选结构化载荷(客户端可读) */
export type McpToolOutcome = {
  text: string;
  structured?: Record<string, unknown>;
};

/** 工具声明:注册表项(name/描述/zod/handler) */
export type McpToolSpec = {
  name: string;
  title: string;
  description: string;
  inputSchema: z.ZodObject;
  handler: (
    userId: string,
    args: Record<string, unknown>,
  ) => Promise<McpToolOutcome>;
};

// —— 契约锚:两域 zod schema 为工具参数单一真源(先于工具数组声明) ——
export const MCP_ENTRY_LIST_INPUT = entryListInputSchema;
export const MCP_ENTRY_CREATE_INPUT = entryCreateInputSchema;
export const MCP_ENTRY_SAVE_INPUT = entrySaveInputSchema;
export const MCP_TYPE_CREATE_INPUT = numberingTypeCreateInputSchema;
export const MCP_BASELINE_INPUT = numberingBaselineUpdateInputSchema;

/** 条目域工具(5,D-03 含删除;写操作经域用例留痕) */
export const entryToolSpecs: McpToolSpec[] = [
  {
    name: "list_entries",
    title: "列内容项",
    description: "列出纳管内容项(active),可按目录过滤;返回目录/名称/类型/版本",
    inputSchema: MCP_ENTRY_LIST_INPUT,
    handler: async (userId, args) => {
      const parsed = MCP_ENTRY_LIST_INPUT.parse(args);
      const rows = await listEntries(userId, parsed);
      return {
        text: `共 ${rows.length} 项`,
        structured: { ok: true, entries: rows },
      };
    },
  },
  {
    name: "get_entry",
    title: "读内容项",
    description: "读取单个内容项详情:聚合信息+全部文件内容",
    inputSchema: z.object({ id: z.string().min(1) }),
    handler: async (userId, args) => {
      const parsed = z.object({ id: z.string().min(1) }).parse(args);
      const detail = await getEntry(userId, parsed.id);
      return {
        text: `${detail.entry.dir}/${detail.entry.name}(v${detail.entry.version},${detail.files.length} 文件)`,
        structured: { ok: true, ...detail },
      };
    },
  },
  {
    name: "create_entry",
    title: "新建内容项",
    description: "新建文档或空技能包(目录限纳管清单,名称不可重复)",
    inputSchema: MCP_ENTRY_CREATE_INPUT,
    handler: async (userId, args) => {
      const parsed = MCP_ENTRY_CREATE_INPUT.parse(args);
      const detail = await createEntry(userId, parsed);
      return {
        text: `已新建 ${detail.entry.dir}/${detail.entry.name}`,
        structured: { ok: true, ...detail },
      };
    },
  },
  {
    name: "save_entry",
    title: "保存内容",
    description:
      "按版本戳保存文件内容(并发冲突会返回明确错误);包内文件可传子目录路径",
    inputSchema: MCP_ENTRY_SAVE_INPUT.extend({ id: z.string().min(1) }),
    handler: async (userId, args) => {
      const parsed = MCP_ENTRY_SAVE_INPUT.extend({
        id: z.string().min(1),
      }).parse(args);
      const { id, ...rest } = parsed;
      const view = await saveEntry(userId, id, rest);
      return {
        text: `已保存 ${view.name}(v${view.version})`,
        structured: { ok: true, entry: view },
      };
    },
  },
  {
    name: "delete_entry",
    title: "删除内容项",
    description: "软删内容项(可恢复,留审计);列表与导出立即排除",
    inputSchema: z.object({ id: z.string().min(1) }),
    handler: async (userId, args) => {
      const parsed = z.object({ id: z.string().min(1) }).parse(args);
      await deleteEntry(userId, parsed.id);
      return {
        text: "已删除(软删,可恢复)",
        structured: { ok: true, id: parsed.id },
      };
    },
  },
];

/** 编号域工具(6,D-04 全开含类型管理) */
export const numberingToolSpecs: McpToolSpec[] = [
  {
    name: "list_types",
    title: "列编号类型",
    description: "列出编号类型(user/admin/item 内置与自定义),含基线与计数",
    inputSchema: z.object({}),
    handler: async (userId) => {
      const rows = await listNumberingTypes(userId);
      return {
        text: `共 ${rows.length} 个类型`,
        structured: { ok: true, types: rows },
      };
    },
  },
  {
    name: "create_type",
    title: "新增编号类型",
    description: "新增自定义编号类型(前缀 2-10 位大写字母,如 DOC)",
    inputSchema: MCP_TYPE_CREATE_INPUT,
    handler: async (userId, args) => {
      const parsed = MCP_TYPE_CREATE_INPUT.parse(args);
      const view = await createNumberingType(userId, parsed);
      return {
        text: `已新增类型 ${view.typeKey}`,
        structured: { ok: true, type: view },
      };
    },
  },
  {
    name: "delete_type",
    title: "删除编号类型",
    description: "软删编号类型(占用记录保留)",
    inputSchema: z.object({ typeId: z.string().min(1) }),
    handler: async (userId, args) => {
      const parsed = z.object({ typeId: z.string().min(1) }).parse(args);
      await deleteNumberingType(userId, parsed.typeId);
      return {
        text: "已删除类型(软删,占用记录保留)",
        structured: { ok: true, typeId: parsed.typeId },
      };
    },
  },
  {
    name: "set_baseline",
    title: "设置历史基线",
    description: "录入/上调历史已用编号基线,取号从基线最大值顺延",
    inputSchema: MCP_BASELINE_INPUT.extend({ typeId: z.string().min(1) }),
    handler: async (userId, args) => {
      const parsed = MCP_BASELINE_INPUT.extend({
        typeId: z.string().min(1),
      }).parse(args);
      const { typeId, baselineMax } = parsed;
      const view = await updateNumberingBaseline(userId, typeId, {
        baselineMax,
      });
      return {
        text: `类型 ${view.typeKey} 基线已设为 ${baselineMax}`,
        structured: { ok: true, type: view },
      };
    },
  },
  {
    name: "issue_number",
    title: "取号",
    description: "按类型取下一个编号(事务化,并发安全);返回 <TYPE>-<N>",
    inputSchema: z.object({ typeId: z.string().min(1) }),
    handler: async (userId, args) => {
      const parsed = z.object({ typeId: z.string().min(1) }).parse(args);
      const result = await issueNumber(userId, parsed.typeId);
      return {
        text: `取号成功:${result.number}`,
        structured: { ok: true, ...result },
      };
    },
  },
  {
    name: "list_issued",
    title: "查占用列表",
    description: "列出某类型已发编号(占用状态与用途标记)",
    inputSchema: z.object({ typeId: z.string().min(1) }),
    handler: async (userId, args) => {
      const parsed = z.object({ typeId: z.string().min(1) }).parse(args);
      const rows = await listIssuedNumbers(userId, parsed.typeId);
      return {
        text: `类型 ${parsed.typeId} 已发 ${rows.length} 号`,
        structured: { ok: true, issued: rows },
      };
    },
  },
];

/** 工具面全集(条目 5 + 编号 6 = 11,顺序无关) */
export const mcpToolSpecs: McpToolSpec[] = [
  ...entryToolSpecs,
  ...numberingToolSpecs,
];
