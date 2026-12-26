/**
 * 内容域校验单一真源:界限常量、请求/响应 wire 契约(zod)。
 * BR-05 纳管目录清单(C-02)同源承载;业务语义项经开发者确认
 * (proposal 评审批准),纯技术默认值标注「建议,待确认」。
 */
import { z } from "zod";

// —— 界限常量(建议,待确认:数值取惯用保守值,可随实现期调整) ——
/** 内容项名称长度上限 */
export const ENTRY_NAME_MAX = 100;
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
 * 纳管根段白名单(BR-05 修订,ITEM-5 D-06,proposal 1.1#6 经开发者批准):
 * 目录动态化的业务语义项——前缀 docs/**、.agents/**;非业务默认值无。
 */
export const MANAGED_ROOT_SEGMENTS = ["docs", ".agents"] as const;

/** 目录分段安全规则与 isPackageRelativePath 同源:每段非空/非上下级段/名字安全。 */
function isSafeDirSegments(dir: string): boolean {
  return dir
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
 * BR-05 目录安全(ITEM-5 D-06 修订,原固定枚举退役为 UI 建议清单):
 * 纳管前缀(docs/**、.agents/**)+ 分段安全 + 至少两级;违反时拒绝。
 */
export function isManagedDir(dir: string): boolean {
  if (dir.length === 0 || dir.length > PACKAGE_PATH_MAX) {
    return false;
  }
  if (dir.startsWith("/") || dir.endsWith("/")) {
    return false;
  }
  const segments = dir.split("/");
  if (segments.length < 2) {
    return false;
  }
  const [root] = segments;
  return (
    (MANAGED_ROOT_SEGMENTS as readonly string[]).includes(root) &&
    isSafeDirSegments(dir)
  );
}

/**
 * BR-05 纳管根目录建议清单(ITEM-5 起校验不再依赖,见 isManagedDir;
 * 保留导出仅供 UI 新建对话框默认项与派生使用)。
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

/** 目录标识(ITEM-5 D-06 放宽:由字面量联合放宽为 string,动态目录承载;B-01 适配面实现期盘点) */
export type EntryDir = string;

// —— 请求 wire 契约 ——

/** GET /api/entries 查询参数(BR-05 放宽:目录动态化,校验同 isManagedDir) */
export const entryListInputSchema = z.object({
  dir: z.string().max(PACKAGE_PATH_MAX).refine(isManagedDir).optional(),
});

/** POST /api/entries 请求体:新建内容项(单文件文档或空多文件包;目录动态化,BR-05 修订) */
export const entryCreateInputSchema = z.object({
  dir: z.string().max(PACKAGE_PATH_MAX).refine(isManagedDir),
  name: z.string().min(1).max(ENTRY_NAME_MAX).regex(NAME_SAFE_RE),
  type: z.enum(["doc", "package"]),
  /** doc 初始文件真实文件名(缺省 `<name>.md`,可自定义,ITEM-7 D-01);package 不收 */
  fileName: z
    .string()
    .min(1)
    .max(ENTRY_NAME_MAX)
    .regex(NAME_SAFE_RE)
    .optional(),
  /** 初始正文;多文件包缺省为空集,实现期定初始文件约定 */
  content: z.string().optional(),
});

/** PUT /api/entries/[id] 请求体:保存携读取时版本戳(BR-01)与目标文件路径(缺省=该条目当前真实路径,ITEM-7 D-09;包内可为子目录相对路径) */
export const entrySaveInputSchema = z.object({
  path: z
    .string()
    .max(PACKAGE_PATH_MAX)
    .refine(isPackageRelativePath)
    .optional(),
  content: z.string(),
  version: z.number().int().positive(),
});

/** PATCH /api/entries/[id]/rename 请求体:重命名/移动(ITEM-7 D-03)——doc 改目录/文件名,package 改目录名;至少一个目标字段,携读取时版本戳(C-05) */
export const renameMoveInputSchema = z
  .object({
    /** 新目录路径(doc/package 均可移动) */
    dir: z.string().max(PACKAGE_PATH_MAX).refine(isManagedDir).optional(),
    /** package 新目录名(整体重命名) */
    name: z.string().min(1).max(ENTRY_NAME_MAX).regex(NAME_SAFE_RE).optional(),
    /** doc 新文件名(真实文件名,单段) */
    fileName: z
      .string()
      .min(1)
      .max(ENTRY_NAME_MAX)
      .regex(NAME_SAFE_RE)
      .optional(),
    version: z.number().int().positive(),
  })
  .refine(
    (input) =>
      input.dir !== undefined ||
      input.name !== undefined ||
      input.fileName !== undefined,
    { message: "RENAME_TARGET_REQUIRED" },
  );
export type RenameMoveInput = z.infer<typeof renameMoveInputSchema>;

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
  /** doc 的唯一文件真实文件名(ITEM-7 D-07,树分型直显;package 不设) */
  fileName?: string;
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

/** POST /api/sync/commit 请求体:按 (dir,name) 定位聚合,携读取时版本戳(BR-02);目录动态化同源放宽(BR-05 修订) */
export const syncCommitInputSchema = z.object({
  dir: z.string().max(PACKAGE_PATH_MAX).refine(isManagedDir),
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
