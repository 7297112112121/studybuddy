/**
 * 接口轨(内容域·重命名/移动 ITEM-7):AC-3 靶直调 route handler,真依赖落库真值。
 * 401 未登录/400 契约校验/409 双冲突/正常臂含文件路径随改;会话走 signInCookie 基座。
 */
import { afterAll, describe, expect, it, vi } from "vitest";

/**
 * 桩面:直调 route handler 无 Next 请求作用域,getCurrentSession 的
 * next/headers 不可用——以可控 Headers 桩替身,cookie 经 authed 注入。
 */
const headersState = vi.hoisted(() => ({ value: new Headers() }));
vi.mock("next/headers", () => ({
  headers: async () => headersState.value,
}));

import { PATCH as renamePatch } from "@/app/api/entries/[id]/rename/route";
import { GET as entryGet } from "@/app/api/entries/[id]/route";
import { POST as entriesPost } from "@/app/api/entries/route";
import { CONTENT_ERROR } from "@/feature/content/error";
import {
  authedRequest,
  jsonRequest,
  signInCookie,
  uniqueSuffix,
} from "./helpers";

// 端点库账号数封顶(ACCOUNT_LIMIT):复用既有端点测试账号,条目名 uniqueSuffix 隔离
const ACCOUNT = {
  username: "pm_content_dir_endpoint_test",
  password: "12345678",
};

const COOKIE = await signInCookie(ACCOUNT);

function authed(path: string, method: string, body?: unknown): Request {
  return authedRequest(headersState, COOKIE, path, method, body);
}

type Envelope = {
  ok: boolean;
  data?: unknown;
  error?: string;
  fieldErrors?: Record<string, string>;
};

async function createDoc(name: string): Promise<string> {
  const body = (await (
    await entriesPost(
      authed("/api/entries", "POST", { dir: "docs/aa", name, type: "doc" }),
    )
  ).json()) as Envelope;
  if (!body.ok) {
    throw new Error(`造号失败:${body.error}`);
  }
  return (body.data as { entry: { id: string } }).entry.id;
}

async function patchRename(
  entryId: string,
  body: Record<string, unknown>,
  cookie?: string,
): Promise<Envelope> {
  const request = cookie
    ? authedRequest(
        headersState,
        cookie,
        `/api/entries/${entryId}/rename`,
        "PATCH",
        body,
      )
    : jsonRequest(`/api/entries/${entryId}/rename`, "PATCH", body);
  return (await (
    await renamePatch(request, {
      params: Promise.resolve({ id: entryId }),
    })
  ).json()) as Envelope;
}

afterAll(() => {
  headersState.value = new Headers();
});

describe("PATCH /api/entries/[id]/rename", () => {
  it("无会话→UNAUTHORIZED", async () => {
    const body = await patchRename("e_none", { fileName: "x.md", version: 1 });
    expect(body.ok).toBe(false);
    expect(body.error).toBe("UNAUTHORIZED");
  });

  it("无任何目标字段→INVALID_INPUT(400 契约臂)", async () => {
    const entryId = await createDoc(`改名缺字段${uniqueSuffix()}`);
    const body = await patchRename(entryId, { version: 1 }, COOKIE);
    expect(body.ok).toBe(false);
    expect(body.error).toBe("INVALID_INPUT");
  });

  it("正常臂:doc 改文件名,版本+1 且详情文件路径随改(AC-3)", async () => {
    const name = `改名正常臂${uniqueSuffix()}`;
    const entryId = await createDoc(name);
    const body = await patchRename(
      entryId,
      { fileName: `${name}-改名.md`, version: 1 },
      COOKIE,
    );
    expect(body.ok).toBe(true);
    expect((body.data as { version: number }).version).toBe(2);
    const detail = (await (
      await entryGet(authed(`/api/entries/${entryId}`, "GET"), {
        params: Promise.resolve({ id: entryId }),
      })
    ).json()) as Envelope;
    expect((detail.data as { files: { path: string }[] }).files[0]?.path).toBe(
      `${name}-改名.md`,
    );
  });

  it("版本不符→CONCURRENT_CONFLICT(409 并发臂)", async () => {
    const entryId = await createDoc(`改名并发${uniqueSuffix()}`);
    const body = await patchRename(
      entryId,
      { fileName: "x.md", version: 99 },
      COOKIE,
    );
    expect(body.ok).toBe(false);
    expect(body.error).toBe(CONTENT_ERROR.CONCURRENT_CONFLICT);
  });

  it("目标文件名与既有路径同名自指→PATH_CONFLICT(409 占用臂)", async () => {
    const name = `改名占用${uniqueSuffix()}`;
    const entryId = await createDoc(name);
    const body = await patchRename(
      entryId,
      { fileName: `${name}.md`, version: 1 },
      COOKIE,
    );
    expect(body.ok).toBe(false);
    expect(body.error).toBe(CONTENT_ERROR.PATH_CONFLICT);
  });
});
