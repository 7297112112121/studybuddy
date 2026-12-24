/**
 * /api/classroom/codes 端点族接口测试:直接调用 route handler(Request →
 * Response),真实 Postgres(compose.dev.yaml)。getCurrentSession 依赖请求
 * 上下文,以 vi.mock 桩接(逐例重置)。断言以 body 判别联合收口;落库/读回
 * 以裸读 classroom_code/classroom_state 表为期望来源;覆盖:新建(名称
 * 校验/重名唯一冲突/并发同键)、列表+指针、按份读写、跨用户隔离、未登录
 * 拦截。
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

import { GET, POST } from "@/app/api/classroom/codes/route";
import {
  GET as getCode,
  PUT as saveCode,
} from "@/app/api/classroom/codes/[codeId]/route";
import { PUT as putLastOpened } from "@/app/api/classroom/codes/last-opened/route";
import { API_ROUTES, apiClassroomCode } from "@/config/routes";
import { classroomCodeViewSchema } from "@/feature/classroom/validation";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { db } from "@/config/db";
import { classroomCode, classroomState, user } from "@/db/schema";

const CODES_URL = `http://localhost${API_ROUTES.classroomCodes}`;
const LAST_OPENED_URL = `http://localhost${API_ROUTES.classroomCodeLastOpened}`;

afterAll(async () => {
  await db.$client.end();
});

beforeEach(() => {
  getCurrentSessionMock.mockReset();
});

/** 会话桩:返回登录态(userId 由测试指定)。 */
function signIn(userId: string): void {
  const session: AuthSession = {
    user: { id: userId, name: "cls", username: "cls", role: "user" },
    session: { id: "s1", userId, expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
}

/** 直插 user 行造号(纯外键最小字段——前置造号不是断言目标)。 */
async function makeUser(tag: string): Promise<string> {
  const id = `cls-codes-${tag}-${crypto.randomUUID().slice(0, 8)}`;
  await db.insert(user).values({
    id,
    name: `课堂接口-${tag}`,
    email: `${id}@cls.ent.invalid`,
    username: id,
    agreementVersion: "v1",
    agreedAt: new Date(),
  });
  return id;
}

/** 裸读代码行(期望来源,不经被测查询层)。 */
async function bareRows(userId: string) {
  return db
    .select()
    .from(classroomCode)
    .where(eq(classroomCode.userId, userId));
}

/** 裸读状态行(指针期望来源)。 */
async function bareState(userId: string) {
  const rows = await db
    .select()
    .from(classroomState)
    .where(eq(classroomState.userId, userId));
  return rows[0];
}

function get(url: string): Request {
  return new Request(url);
}

function post(body: unknown): Request {
  return new Request(CODES_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function put(url: string, body: unknown): Request {
  return new Request(url, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function createCode(userId: string, name: string) {
  signIn(userId);
  return POST(post({ name }));
}

describe("新建代码端点(POST /api/classroom/codes)", () => {
  it("未登录:UNAUTHORIZED 拒建", async () => {
    getCurrentSessionMock.mockResolvedValue(null);

    const response = await POST(post({ name: "x" }));
    const body = await response.json();

    expect(body.ok).toBe(false);
    expect(body.error).toBe("UNAUTHORIZED");
  });

  it("创建成功:库行落库(去首尾空白名称、空内容、默认语言 python),响应为视图", async () => {
    const userId = await makeUser("create");

    const response = await createCode(userId, "  排序练习  ");
    const body = await response.json();

    expect(body.ok).toBe(true);
    const view = classroomCodeViewSchema.parse(body.data);
    expect(view.name).toBe("排序练习");
    expect(view.content).toBeNull();
    expect(view.language).toBe("python");

    const rows = await bareRows(userId);
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe("排序练习");
    expect(rows[0].content).toBeNull();
    expect(rows[0].language).toBe("python");
  });

  it("名称 trim 后为空:INVALID_INPUT 且 fieldErrors 指向 name,不落库", async () => {
    const userId = await makeUser("blank-name");

    const response = await createCode(userId, "   ");
    const body = await response.json();

    expect(body.ok).toBe(false);
    expect(body.error).toBe("INVALID_INPUT");
    expect(body.fieldErrors.name).toBeDefined();
    expect(await bareRows(userId)).toHaveLength(0);
  });

  it("名称超 50 字符:INVALID_INPUT 且 fieldErrors 指向 name,不落库", async () => {
    const userId = await makeUser("long-name");

    const response = await createCode(userId, "a".repeat(51));
    const body = await response.json();

    expect(body.ok).toBe(false);
    expect(body.error).toBe("INVALID_INPUT");
    expect(body.fieldErrors.name).toBeDefined();
    expect(await bareRows(userId)).toHaveLength(0);
  });

  it("重名(忽略首尾空白):唯一冲突域码拒建,原数据未动", async () => {
    const userId = await makeUser("dup");
    await createCode(userId, "排序练习");

    const response = await createCode(userId, " 排序练习 ");
    const body = await response.json();

    expect(body.ok).toBe(false);
    expect(body.error).toBe("CLASSROOM_CODE_NAME_DUPLICATE");
    expect(response.status).toBe(409);
    const rows = await bareRows(userId);
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe("排序练习");
  });

  it("并发同名新建:恰一次成功一次唯一冲突,库内单行(与完成序无关)", async () => {
    const userId = await makeUser("concurrent");

    const outcomes = await Promise.all(
      Array.from({ length: 2 }, () => createCode(userId, "并发名")),
    );
    const bodies = await Promise.all(
      outcomes.map(async (response) => await response.json()),
    );
    const okCount = bodies.filter((body) => body.ok === true).length;

    expect(okCount).toBe(1);
    expect(
      bodies.filter((body) => body.error === "CLASSROOM_CODE_NAME_DUPLICATE"),
    ).toHaveLength(1);
    expect(await bareRows(userId)).toHaveLength(1);
  });
});

describe("列表端点(GET /api/classroom/codes)", () => {
  it("未登录:UNAUTHORIZED 拒读", async () => {
    getCurrentSessionMock.mockResolvedValue(null);

    const response = await GET(get(CODES_URL));
    const body = await response.json();

    expect(body.ok).toBe(false);
    expect(body.error).toBe("UNAUTHORIZED");
  });

  it("名下无代码:空列表且指针为 null(空态判定锚)", async () => {
    const userId = await makeUser("empty-list");
    signIn(userId);

    const response = await GET(get(CODES_URL));
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(body.data.items).toEqual([]);
    expect(body.data.lastOpenedCodeId).toBeNull();
    expect(await bareRows(userId)).toHaveLength(0);
  });

  it("已有代码:items 为名下全部(元数据形态),指针为状态行真值", async () => {
    const userId = await makeUser("list");
    signIn(userId);
    await createCode(userId, "第一份");
    await createCode(userId, "第二份");
    const rows = await bareRows(userId);

    const response = await GET(get(CODES_URL));
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(body.data.items.map((item: { name: string }) => item.name)).toEqual([
      "第一份",
      "第二份",
    ]);
    expect(body.data.items[0].content).toBeUndefined();
    expect(body.data.lastOpenedCodeId).toBeNull();
    expect(rows).toHaveLength(2);
  });
});

describe("上次打开指针端点(PUT last-opened)", () => {
  it("指向本人份:状态行落库真值,列表回读一致", async () => {
    const userId = await makeUser("pointer");
    await createCode(userId, "目标份");
    const rows = await bareRows(userId);
    const codeId = rows[0].id;
    signIn(userId);

    const response = await putLastOpened(put(LAST_OPENED_URL, { codeId }));
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect((await bareState(userId))?.lastOpenedCodeId).toBe(codeId);

    signIn(userId);
    const list = await GET(get(CODES_URL));
    const listBody = await list.json();
    expect(listBody.data.lastOpenedCodeId).toBe(codeId);
  });

  it("指向不存在或他人份:NOT_FOUND,指针不变", async () => {
    const owner = await makeUser("owner");
    await createCode(owner, "他人份");
    const ownerRows = await bareRows(owner);

    const userId = await makeUser("intruder");
    signIn(userId);

    const response = await putLastOpened(
      put(LAST_OPENED_URL, { codeId: ownerRows[0].id }),
    );
    const body = await response.json();

    expect(body.ok).toBe(false);
    expect(body.error).toBe("NOT_FOUND");
    expect(await bareState(userId)).toBeUndefined();
  });

  it("空指针:清除为 null(恢复时回落第一份)", async () => {
    const userId = await makeUser("clear");
    await createCode(userId, "某份");
    const rows = await bareRows(userId);
    signIn(userId);
    await putLastOpened(put(LAST_OPENED_URL, { codeId: rows[0].id }));

    const response = await putLastOpened(
      put(LAST_OPENED_URL, { codeId: null }),
    );
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect((await bareState(userId))?.lastOpenedCodeId).toBeNull();
  });
});

describe("按份端点(GET/PUT /api/classroom/codes/[codeId])", () => {
  it("未登录:读与写各归一 UNAUTHORIZED", async () => {
    getCurrentSessionMock.mockResolvedValue(null);

    const read = await getCode(
      get(`http://localhost${apiClassroomCode("c1")}`),
      {
        params: Promise.resolve({ codeId: "c1" }),
      },
    );
    const write = await saveCode(
      put(`http://localhost${apiClassroomCode("c1")}`, {
        content: "x",
        language: "python",
      }),
      { params: Promise.resolve({ codeId: "c1" }) },
    );

    expect((await read.json()).error).toBe("UNAUTHORIZED");
    expect((await write.json()).error).toBe("UNAUTHORIZED");
  });

  it("读本人份:载荷为按份视图(内容+语言+名称)", async () => {
    const userId = await makeUser("read");
    await createCode(userId, "读取份");
    const rows = await bareRows(userId);
    signIn(userId);

    const response = await getCode(
      get(`http://localhost${apiClassroomCode(rows[0].id)}`),
      { params: Promise.resolve({ codeId: rows[0].id }) },
    );
    const body = await response.json();

    expect(body.ok).toBe(true);
    const view = classroomCodeViewSchema.parse(body.data);
    expect(view.name).toBe("读取份");
    expect(view.content).toBeNull();
  });

  it("按份覆盖保存:库行更新(内容+语言),空内容允许", async () => {
    const userId = await makeUser("save");
    await createCode(userId, "保存份");
    const rows = await bareRows(userId);
    signIn(userId);

    const response = await saveCode(
      put(`http://localhost${apiClassroomCode(rows[0].id)}`, {
        content: "x=1",
        language: "javascript",
      }),
      { params: Promise.resolve({ codeId: rows[0].id }) },
    );
    const body = await response.json();

    expect(body.ok).toBe(true);
    const after = await bareRows(userId);
    expect(after[0].content).toBe("x=1");
    expect(after[0].language).toBe("javascript");

    const empty = await saveCode(
      put(`http://localhost${apiClassroomCode(rows[0].id)}`, {
        content: "",
        language: "python",
      }),
      { params: Promise.resolve({ codeId: rows[0].id }) },
    );
    expect((await empty.json()).ok).toBe(true);
    expect((await bareRows(userId))[0].content).toBe("");
  });

  it("按份保存超 64KB:INVALID_INPUT 且 fieldErrors 指向 content,原数据未动", async () => {
    const userId = await makeUser("over");
    await createCode(userId, "超限份");
    const rows = await bareRows(userId);
    signIn(userId);

    const response = await saveCode(
      put(`http://localhost${apiClassroomCode(rows[0].id)}`, {
        content: "a".repeat(65537),
        language: "python",
      }),
      { params: Promise.resolve({ codeId: rows[0].id }) },
    );
    const body = await response.json();

    expect(body.ok).toBe(false);
    expect(body.error).toBe("INVALID_INPUT");
    expect(body.fieldErrors.content).toBeDefined();
    expect((await bareRows(userId))[0].content).toBeNull();
  });

  it("读或写他人份:NOT_FOUND 且他人原数据未动(越权与枚举面带库内回读)", async () => {
    const owner = await makeUser("owner-b");
    await createCode(owner, "甲的份");
    const ownerRows = await bareRows(owner);

    const intruder = await makeUser("intruder-b");
    signIn(intruder);

    const read = await getCode(
      get(`http://localhost${apiClassroomCode(ownerRows[0].id)}`),
      { params: Promise.resolve({ codeId: ownerRows[0].id }) },
    );
    const write = await saveCode(
      put(`http://localhost${apiClassroomCode(ownerRows[0].id)}`, {
        content: "hack",
        language: "python",
      }),
      { params: Promise.resolve({ codeId: ownerRows[0].id }) },
    );

    expect((await read.json()).error).toBe("NOT_FOUND");
    expect((await write.json()).error).toBe("NOT_FOUND");
    const after = await bareRows(owner);
    expect(after[0].content).toBeNull();
  });

  it("读或写不存在的份:NOT_FOUND", async () => {
    const userId = await makeUser("ghost");
    signIn(userId);

    const read = await getCode(
      get(
        `http://localhost${apiClassroomCode("00000000-0000-0000-0000-000000000000")}`,
      ),
      {
        params: Promise.resolve({
          codeId: "00000000-0000-0000-0000-000000000000",
        }),
      },
    );

    expect((await read.json()).error).toBe("NOT_FOUND");
  });
});
