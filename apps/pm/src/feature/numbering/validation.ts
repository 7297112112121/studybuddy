/**
 * 编号域校验单一真源:界限常量、请求/响应 wire 契约(zod)。
 * 业务语义项经开发者确认(proposal D-01~D-08),纯技术默认值
 * 标注「建议,待确认」。类型不存在/已软删归 API_ERROR.NOT_FOUND,
 * 不在本域码表重复。
 */
import { z } from "zod";

// —— 界限常量 ——
/** 编号类型前缀:大写字母 2-10(D-03/BR-03) */
export const TYPE_KEY_RE = /^[A-Z]{2,10}$/;
/** 内置预置类型前缀(D-05,种子 SQL 同源词汇) */
export const BUILTIN_TYPE_KEYS = ["USER", "ADMIN", "ITEM"] as const;
/** 基线下限(0=无历史);上限取 int 安全量级(建议,待确认) */
export const BASELINE_MIN = 0;

// —— 请求 wire 契约 ——

/** POST /api/numbering/types 请求体:新增自定义类型(指定前缀) */
export const numberingTypeCreateInputSchema = z.object({
  typeKey: z.string().regex(TYPE_KEY_RE),
});

/** PUT /api/numbering/types/[id] 请求体:录入/上调历史基线 */
export const numberingBaselineUpdateInputSchema = z.object({
  baselineMax: z.number().int().min(BASELINE_MIN),
});

/** POST /api/sync/numbering/issue 请求体:CLI 按 typeKey 取号(前缀约束同 BR-03) */
export const numberingIssueByKeyInputSchema = z.object({
  typeKey: z.string().regex(TYPE_KEY_RE),
});

// —— 响应 wire 契约 ——

/** 类型视图(active 列表项;issuedCount 为已发编号数) */
export type NumberingTypeView = {
  id: string;
  typeKey: string;
  isBuiltin: boolean;
  baselineMax: number;
  status: "active" | "deleted";
  issuedCount: number;
  createdAt: string;
};

/** 占用编号视图(AC-4:编号+占用状态;用途标记免,D-02) */
export type IssuedNumberView = {
  id: string;
  typeId: string;
  number: number;
  issuedBy: string;
  issuedAt: string;
};

/** 取号结果(EV-01) */
export type IssueNumberResult = {
  id: string;
  typeId: string;
  number: number;
  issuedAt: string;
};
