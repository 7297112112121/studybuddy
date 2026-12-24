/**
 * 接口轨(编号域):AC 靶直调 route handler,真依赖落库真值。
 * 会话自注册唯一账户后经 /sign-in/username 取 cookie(dev-user.sql 为
 * apps/web 形态,与 pm 精简 auth-schema 不匹配,见 plan.md L-06);
 * 类型前缀唯一造号隔离,无 teardown;收尾关闭自建连接。
 * 内置类型依赖种子 SQL 已执行(C-04)。
 */
import { afterAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";

/**
 * 桩面:直调 route handler 无 Next 请求作用域,getCurrentSession 的
 * next/headers 不可用——以可控 Headers 桩替身,cookie 由 authed() 注入
 * (断言语义不变,N-01 无会话分支经空 Headers 承载)。
 */
const headersState = vi.hoisted(() => ({ value: new Headers() }));
vi.mock("next/headers", () => ({
  headers: async () => headersState.value,
}));

import { db } from "@/config/db";
import { issuedNumber } from "@/db/schema";
import {
  GET as typesGet,
  POST as typesPost,
} from "@/app/api/numbering/types/route";
import {
  DELETE as typeDelete,
  PUT as typePut,
} from "@/app/api/numbering/types/[id]/route";
import { POST as issuePost } from "@/app/api/numbering/types/[id]/issue/route";
import { GET as issuedGet } from "@/app/api/numbering/types/[id]/issued/route";
import { POST as authPost } from "@/app/api/auth/[...all]/route";
import { POST as registerPost } from "@/app/api/auth/register/route";
import { jsonRequest, uniqueTypeKey } from "./helpers";

const ACCOUNT = {
  username: "pm_num_endpoint_test",
  password: "12345678",
};

/** 确保测试账户存在(已存在/达上限容忍)并登录,汇出 cookie 头(跨用例复用)。 */
async function signInCookie(): Promise<string> {
  const origin = { origin: "http://localhost:3000" };
  await registerPost(
    jsonRequest("/api/auth/register", "POST", {
      username: ACCOUNT.username,
      password: ACCOUNT.password,
    }),
  ).catch(() => undefined);
  const response = await authPost(
    jsonRequest(
      "/api/auth/sign-in/username",
      "POST",
      {
        username: ACCOUNT.username,
        password: ACCOUNT.password,
      },
      origin,
    ),
  );
  const cookies = response.headers.getSetCookie();
  if (cookies.length === 0) {
    throw new Error(
      `登录失败:未取得会话 cookie status=${response.status} body=${await response.text()}`,
    );
  }
  return cookies.map((c) => c.split(";")[0]).join("; ");
}

const COOKIE = await signInCookie();

function authed(path: string, method: string, body?: unknown): Request {
  headersState.value = new Headers({ cookie: COOKIE });
  return jsonRequest(path, method, body, { cookie: COOKIE });
}

/** [id] 路由直调的 context 构造(与 Next RouteContext 同形)。 */
function ctx(id: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id }) };
}

type Envelope = {
  ok: boolean;
  data?: unknown;
  error?: string;
  fieldErrors?: Record<string, string>;
};

async function createType(typeKey: string): Promise<{ id: string }> {
  const body = (await (
    await typesPost(authed("/api/numbering/types", "POST", { typeKey }))
  ).json()) as { data?: { id: string } };
  return { id: body.data?.id ?? "" };
}

async function issueOnce(typeId: string): Promise<Envelope> {
  return (await (
    await issuePost(
      authed(`/api/numbering/types/${typeId}/issue`, "POST"),
      ctx(typeId),
    )
  ).json()) as Envelope;
}

describe("编号类型端点", () => {
  it("N-01 无会话读类型列表:归一未授权", async () => {
    headersState.value = new Headers();
    const response = await typesGet(jsonRequest("/api/numbering/types", "GET"));
    const body = (await response.json()) as Envelope;
    expect(body.ok).toBe(false);
    expect(body.error).toBe("UNAUTHORIZED");
  });

  it("N-12 类型列表含内置 user/admin/item(AC-1)", async () => {
    const response = await typesGet(authed("/api/numbering/types", "GET"));
    const body = (await response.json()) as {
      ok: boolean;
      data?: { typeKey: string; isBuiltin: boolean }[];
    };
    expect(body.ok).toBe(true);
    const keys = (body.data ?? []).map((t) => t.typeKey);
    expect(keys).toEqual(expect.arrayContaining(["USER", "ADMIN", "ITEM"]));
  });

  it("N-02 前缀非法:归一输入无效带字段错误", async () => {
    const response = await typesPost(
      authed("/api/numbering/types", "POST", { typeKey: "abc" }),
    );
    const body = (await response.json()) as Envelope;
    expect(body.ok).toBe(false);
    expect(body.error).toBe("INVALID_INPUT");
    expect(body.fieldErrors?.typeKey).toBeTruthy();
  });

  it("N-03 前缀重名(含软删):TYPE_KEY_TAKEN 409", async () => {
    const typeKey = uniqueTypeKey();
    await createType(typeKey);
    const body = (await (
      await typesPost(authed("/api/numbering/types", "POST", { typeKey }))
    ).json()) as Envelope;
    expect(body.ok).toBe(false);
    expect(body.error).toBe("TYPE_KEY_TAKEN");
  });

  it("N-08 连续取号递增不重复且旧号不发(AC-2)", async () => {
    const { id: typeId } = await createType(uniqueTypeKey());
    const first = await issueOnce(typeId);
    const second = await issueOnce(typeId);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    expect(first.data && (first.data as { number: number }).number).toBe(1);
    expect(second.data && (second.data as { number: number }).number).toBe(2);
  });

  it("N-09 并发取号两请求各得不同编号(AC-3)", async () => {
    const { id: typeId } = await createType(uniqueTypeKey());
    const [a, b] = await Promise.all([issueOnce(typeId), issueOnce(typeId)]);
    expect(a.ok).toBe(true);
    expect(b.ok).toBe(true);
    expect((a.data as { number: number }).number).not.toBe(
      (b.data as { number: number }).number,
    );
  });

  it("N-11 取号后占用列表含新编号与占用状态(AC-4)", async () => {
    const { id: typeId } = await createType(uniqueTypeKey());
    const issued = await issueOnce(typeId);
    const body = (await (
      await issuedGet(
        authed(`/api/numbering/types/${typeId}/issued`, "GET"),
        ctx(typeId),
      )
    ).json()) as Envelope;
    expect(body.ok).toBe(true);
    const numbers = (body.data as { number: number }[]).map((r) => r.number);
    expect(numbers).toContain((issued.data as { number: number }).number);
  });

  it("N-06 基线回缩:BASELINE_SHRINK 409(BR-06)", async () => {
    const { id: typeId } = await createType(uniqueTypeKey());
    await typePut(
      authed(`/api/numbering/types/${typeId}`, "PUT", { baselineMax: 7 }),
      ctx(typeId),
    );
    const body = (await (
      await typePut(
        authed(`/api/numbering/types/${typeId}`, "PUT", { baselineMax: 3 }),
        ctx(typeId),
      )
    ).json()) as Envelope;
    expect(body.ok).toBe(false);
    expect(body.error).toBe("BASELINE_SHRINK");
  });

  it("N-07 录入基线后取号从基线顺延(AC-6)", async () => {
    const { id: typeId } = await createType(uniqueTypeKey());
    await typePut(
      authed(`/api/numbering/types/${typeId}`, "PUT", { baselineMax: 100 }),
      ctx(typeId),
    );
    const issued = await issueOnce(typeId);
    expect(issued.ok).toBe(true);
    expect((issued.data as { number: number }).number).toBe(101);
  });

  it("N-10 软删类型后占用记录保留可查(AC-5 修订)", async () => {
    const { id: typeId } = await createType(uniqueTypeKey());
    await issueOnce(typeId);
    const del = (await (
      await typeDelete(
        authed(`/api/numbering/types/${typeId}`, "DELETE"),
        ctx(typeId),
      )
    ).json()) as Envelope;
    expect(del.ok).toBe(true);

    const rows = await db
      .select({ number: issuedNumber.number })
      .from(issuedNumber)
      .where(eq(issuedNumber.typeId, typeId));
    expect(rows.length).toBeGreaterThan(0);

    const issuedAfter = (await (
      await issuedGet(
        authed(`/api/numbering/types/${typeId}/issued`, "GET"),
        ctx(typeId),
      )
    ).json()) as Envelope;
    expect(issuedAfter.ok).toBe(true);
    expect((issuedAfter.data as unknown[]).length).toBeGreaterThan(0);

    const listAfter = (await (
      await typesGet(authed("/api/numbering/types", "GET"))
    ).json()) as { data?: { id: string }[] };
    expect((listAfter.data ?? []).find((t) => t.id === typeId)).toBeUndefined();
  });
});

afterAll(async () => {
  await db.$client.end();
});
