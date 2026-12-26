/**
 * 统一接口客户端请求层(D-02~D-06 客户端侧):URL、方法、请求组装与响应复验。
 * 信封形 {ok:true,data}/{ok:false,error} 判别;失败臂归一为请求层错误抛出,
 * 由调用侧(表单/编排)按错误分支呈现。
 */
import type { EntryDetail, EntryView, ExportResult } from "./validation";

/** 请求载荷类型 */
export type EntryCreateInput = {
  dir: string;
  name: string;
  type: "doc" | "package";
  /** doc 初始文件真实文件名(缺省 `<name>.md>`,ITEM-7 D-01);package 不传 */
  fileName?: string;
  content?: string;
};
export type EntrySaveInput = {
  path?: string;
  content: string;
  version: number;
};
/** 重命名/移动载荷(ITEM-7 D-03):至少一个目标字段 */
export type EntryRenameInput = {
  dir?: string;
  name?: string;
  fileName?: string;
  version: number;
};

type Envelope<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

/** 信封复验:失败臂折算为请求层错误(错误码承载),成功臂取 data。 */
async function unwrap<T>(response: Response): Promise<T> {
  const body = (await response.json()) as Envelope<T>;
  if (!body.ok) {
    throw new Error(body.error);
  }
  return body.data;
}

/** 列表读:GET /api/entries?dir= */
export async function requestEntryList(dir?: string): Promise<EntryView[]> {
  const query = dir ? `?dir=${encodeURIComponent(dir)}` : "";
  return unwrap<EntryView[]>(
    await fetch(`/api/entries${query}`, { method: "GET" }),
  );
}

/** 详情读:GET /api/entries/[id] */
export async function requestEntryDetail(
  entryId: string,
): Promise<EntryDetail> {
  return unwrap<EntryDetail>(
    await fetch(`/api/entries/${encodeURIComponent(entryId)}`, {
      method: "GET",
    }),
  );
}

/** 新建写:POST /api/entries */
export async function requestEntryCreate(
  input: EntryCreateInput,
): Promise<EntryDetail> {
  return unwrap<EntryDetail>(
    await fetch("/api/entries", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    }),
  );
}

/** 保存写:PUT /api/entries/[id](BR-01,冲突 409 由调用方折算提示) */
export async function requestEntrySave(
  entryId: string,
  input: EntrySaveInput,
): Promise<EntryView> {
  return unwrap<EntryView>(
    await fetch(`/api/entries/${encodeURIComponent(entryId)}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    }),
  );
}

/** 删除写:DELETE /api/entries/[id](BR-02,调用方先弹确认) */
export async function requestEntryDelete(entryId: string): Promise<void> {
  await unwrap<undefined>(
    await fetch(`/api/entries/${encodeURIComponent(entryId)}`, {
      method: "DELETE",
    }),
  );
}

/** 重命名/移动写:PATCH /api/entries/[id]/rename(ITEM-7 D-03,冲突 409 由调用方折算提示) */
export async function requestEntryRename(
  entryId: string,
  input: EntryRenameInput,
): Promise<EntryView> {
  return unwrap<EntryView>(
    await fetch(`/api/entries/${encodeURIComponent(entryId)}/rename`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    }),
  );
}

/** 导出写:POST /api/exports */
export async function requestExport(): Promise<ExportResult> {
  return unwrap<ExportResult>(await fetch("/api/exports", { method: "POST" }));
}

/** CLI 令牌签发写:POST /api/auth/token(会话认证);明文仅本次响应返回(D-03) */
export async function requestIssueCliToken(): Promise<{ token: string }> {
  return unwrap<{ token: string }>(
    await fetch("/api/auth/token", { method: "POST" }),
  );
}
