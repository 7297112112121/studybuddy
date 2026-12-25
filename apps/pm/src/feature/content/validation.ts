/**
 * 内容域校验单一真源:界限常量、请求/响应 wire 契约(zod)。
 * BR-05 纳管目录清单(C-02)同源承载;业务语义项经开发者确认
 * (proposal 评审批准),纯技术默认值标注「建议,待确认」。
 */
import { z } from "zod";

// —— 界限常量(建议,待确认:数值取惯用保守值,可随实现期调整) ——
/** 内容项名称长度上限 */
export const ENTRY_NAME_MAX = 100;
/** 单文件文档的约定文件路径 */
export const DOC_DEFAULT_PATH = "content.md";
/** 内容项/文件路径名禁跨目录分隔符(防路径逃逸,建议,待确认) */
export const NAME_SAFE_RE = /^[^/\\]+$/;
/** 包内文件路径长度上限 */
export const PACKAGE_PATH_MAX = 200;

/**
 * 包内相对路径(D-ACC-2 修复):以 / 分层,每段同条目名安全规则;
 * 禁绝对路径/反斜杠/空段/上下级段(防导出路径逃逸)。
 */
export function isPackageRelativePath(p: string): boolean {
  if (p.length === 0 || p.length > PACKAGE_PATH_MAX) {
    return false;
  }
  if (p.startsWith("/")) {
    return false;
  }
  return p
    .split("/")
    .every(
      (segment) =>
        segment.length > 0 &&
        segment !== "." &&
        segment !== ".." &&
        NAME_SAFE_RE.test(segment),
    );
}

/**
 * BR-05 纳管目录清单(C-02 固定):docs/ 全部现存子目录+根文档归 docs/root,
 * .agents/rules 与 .agents/skills;扩充走另立故事改本清单。
 */
export const ENTRY_DIRS = [
  "docs/adr",
  "docs/refactor",
  "docs/bugfix",
  "docs/test",
  "docs/other",
  "docs/admin-dev",
  "docs/user-dev",
  "docs/item",
  "docs/root",
  ".agents/rules",
  ".agents/skills",
] as const;

export type EntryDir = (typeof ENTRY_DIRS)[number];

// —— 请求 wire 契约 ——

/** GET /api/entries 查询参数 */
export const entryListInputSchema = z.object({
  dir: z.enum(ENTRY_DIRS).optional(),
});

/** POST /api/entries 请求体:新建内容项(单文件文档或空多文件包) */
export const entryCreateInputSchema = z.object({
  dir: z.enum(ENTRY_DIRS),
  name: z.string().min(1).max(ENTRY_NAME_MAX).regex(NAME_SAFE_RE),
  type: z.enum(["doc", "package"]),
  /** 初始正文;多文件包缺省为空集,实现期定初始文件约定 */
  content: z.string().optional(),
});

/** PUT /api/entries/[id] 请求体:保存携读取时版本戳(BR-01)与目标文件路径(doc 缺省约定名,包内可为子目录相对路径) */
export const entrySaveInputSchema = z.object({
  path: z
    .string()
    .max(PACKAGE_PATH_MAX)
    .refine(isPackageRelativePath)
    .optional(),
  content: z.string(),
  version: z.number().int().positive(),
});

// —— 响应 wire 契约 ——

/** 列表视图项 */
export type EntryView = {
  id: string;
  dir: EntryDir;
  name: string;
  type: "doc" | "package";
  status: "active" | "deleted";
  version: number;
  fileCount: number;
  updatedAt: string;
};

/** 详情:聚合根+组成文件 */
export type EntryFileView = {
  id: string;
  path: string;
  content: string;
  updatedAt: string;
};

export type EntryDetail = {
  entry: EntryView;
  files: EntryFileView[];
};

/** 导出结果(BR-03 全量快照) */
export type ExportResult = {
  exportedAt: string;
  count: number;
};

// —— CLI 同步 wire 契约(ITEM-3,D-10) ——

/** POST /api/sync/commit 请求体:按 (dir,name) 定位聚合,携读取时版本戳(BR-02) */
export const syncCommitInputSchema = z.object({
  dir: z.enum(ENTRY_DIRS),
  name: z.string().min(1).max(ENTRY_NAME_MAX).regex(NAME_SAFE_RE),
  path: z.string().max(PACKAGE_PATH_MAX).refine(isPackageRelativePath),
  content: z.string(),
  version: z.number().int().positive(),
});
export type SyncCommitInput = z.infer<typeof syncCommitInputSchema>;

/** GET /api/sync/pull 响应:全量 active 聚合投影(BR-04,deleted 不出现) */
export type SyncPullFile = { path: string; content: string };
export type SyncPullEntry = {
  dir: EntryDir;
  name: string;
  version: number;
  type: "doc" | "package";
  files: SyncPullFile[];
};
export type SyncPullSnapshot = { entries: SyncPullEntry[] };
