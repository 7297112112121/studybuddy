/**
 * 编号域客户端请求层(D-01~D-06 客户端侧):URL、方法、请求组装与响应复验。
 * 信封形 {ok:true,data}/{ok:false,error} 判别;失败臂归一为请求层错误抛出,
 * 由调用侧(表单/编排)按错误分支呈现。与 content 域同构。
 */
import type {
  IssueNumberResult,
  IssuedNumberView,
  NumberingTypeView,
} from "./validation";

/** 请求载荷类型 */
export type NumberingTypeCreateInput = { typeKey: string };
export type NumberingBaselineUpdateInput = { baselineMax: number };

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

/** 类型列表读:GET /api/numbering/types */
export async function requestNumberingTypeList(): Promise<NumberingTypeView[]> {
  return unwrap<NumberingTypeView[]>(
    await fetch("/api/numbering/types", { method: "GET" }),
  );
}

/** 新增类型写:POST /api/numbering/types */
export async function requestNumberingTypeCreate(
  input: NumberingTypeCreateInput,
): Promise<NumberingTypeView> {
  return unwrap<NumberingTypeView>(
    await fetch("/api/numbering/types", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    }),
  );
}

/** 基线录入写:PUT /api/numbering/types/[id](BR-06,冲突 409 由调用方折算提示) */
export async function requestBaselineUpdate(
  typeId: string,
  input: NumberingBaselineUpdateInput,
): Promise<NumberingTypeView> {
  return unwrap<NumberingTypeView>(
    await fetch(`/api/numbering/types/${encodeURIComponent(typeId)}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    }),
  );
}

/** 删除类型写:DELETE /api/numbering/types/[id](BR-05,调用方先弹确认) */
export async function requestNumberingTypeDelete(
  typeId: string,
): Promise<void> {
  await unwrap<undefined>(
    await fetch(`/api/numbering/types/${encodeURIComponent(typeId)}`, {
      method: "DELETE",
    }),
  );
}

/** 取号写:POST /api/numbering/types/[id]/issue(BR-02,冲突 409 由调用方折算提示) */
export async function requestIssueNumber(
  typeId: string,
): Promise<IssueNumberResult> {
  return unwrap<IssueNumberResult>(
    await fetch(`/api/numbering/types/${encodeURIComponent(typeId)}/issue`, {
      method: "POST",
    }),
  );
}

/** 占用列表读:GET /api/numbering/types/[id]/issued(AC-4) */
export async function requestIssuedNumberList(
  typeId: string,
): Promise<IssuedNumberView[]> {
  return unwrap<IssuedNumberView[]>(
    await fetch(`/api/numbering/types/${encodeURIComponent(typeId)}/issued`, {
      method: "GET",
    }),
  );
}
