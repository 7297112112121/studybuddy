/**
 * /api/bank 题库端点接口测试:直接调用 route handler(Request →
 * Response),真实 Postgres(compose.dev.yaml)。getCurrentSession 依赖
 * 请求上下文,以 vi.mock 桩接(逐例重置)。断言以 HTTP 状态码 + body
 * 判别;落库/读回以裸读 bankQuestion 表为期望来源(禁由被测查询层推导);
 * wire 全形状契约经响应契约 schema 复验收口。
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const { getCurrentSessionMock } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

import { DELETE } from "@/app/api/bank/questions/[id]/route";
import { GET, POST } from "@/app/api/bank/questions/route";
import { GET as getTree } from "@/app/api/bank/tree/route";
import { bankQuestionViewSchema } from "@/feature/bank/validation";
import { API_ROUTES, apiBankQuestion } from "@/config/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { db } from "@/config/db";
import { bankQuestion, user } from "@/db/schema";

const QUESTIONS_BASE = `http://localhost${API_ROUTES.bankQuestions}`;
const TREE_BASE = `http://localhost${API_ROUTES.bankTree}`;
const ORIGIN = "http://localhost";

afterAll(async () => {
  await db.$client.end();
});

beforeEach(() => {
  getCurrentSessionMock.mockReset();
});

/** 会话桩:返回登录态(userId 由测试指定)。 */
function signIn(userId: string): void {
  const session: AuthSession = {
    user: { id: userId, name: "bank", username: "bank", role: "user" },
    session: { id: "s1", userId, expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
}

/** 直插 user 行造号(纯外键最小字段——前置造号不是断言目标)。 */
async function makeUser(tag: string): Promise<string> {
  const id = `bank-q-${tag}-${crypto.randomUUID().slice(0, 8)}`;
  await db.insert(user).values({
    id,
    name: `题库接口-${tag}`,
    email: `${id}@bank.ent.invalid`,
    username: id,
    agreementVersion: "v1",
    agreedAt: new Date(),
  });
  return id;
}

/** 裸读 bankQuestion 作期望来源(期望值独立于被测查询层)。 */
function questionsOf(userId: string) {
  return db.select().from(bankQuestion).where(eq(bankQuestion.userId, userId));
}

const choiceQuestion = {
  type: "choice",
  stem: "TCP 三次握手的顺序是什么?",
  options: ["SYN→SYN-ACK→ACK", "ACK→SYN→SYN-ACK", "SYN→ACK→SYN-ACK", "FIN→ACK"],
  answer: "SYN→SYN-ACK→ACK",
  keyPoints: null,
};

const trueFalseQuestion = {
  type: "true_false",
  stem: "UDP 是面向连接的传输层协议。",
  options: null,
  answer: "错",
  keyPoints: null,
};

const shortAnswerQuestion = {
  type: "short_answer",
  stem: "简述进程与线程的区别。",
  options: null,
  answer: "进程是资源分配的基本单位,线程是调度执行的基本单位。",
  keyPoints: ["资源分配", "调度执行", "地址空间"],
};

function batchOf(
  subject: string,
  chapter: string,
  questions: unknown[] = [
    choiceQuestion,
    trueFalseQuestion,
    shortAnswerQuestion,
  ],
) {
  return { subject, chapter, questions };
}

function postJson(body: unknown): Promise<Response> {
  return POST(
    new Request(QUESTIONS_BASE, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

function getQuestions(subject: string, chapter: string): Promise<Response> {
  return GET(
    new Request(
      `${QUESTIONS_BASE}?subject=${encodeURIComponent(subject)}&chapter=${encodeURIComponent(chapter)}`,
    ),
  );
}

function questionUrl(id: string): string {
  return `${ORIGIN}${apiBankQuestion(id)}`;
}

function del(id: string): Promise<Response> {
  return DELETE(new Request(questionUrl(id), { method: "DELETE" }), {
    params: Promise.resolve({ id }),
  });
}

describe("/api/bank(tests/endpoint/bank/questions)", () => {
  it("无会话:题目读/写/删与分组索引各归一 UNAUTHORIZED(401)", async () => {
    getCurrentSessionMock.mockResolvedValue(null);
    const listResponse = await getQuestions("计算机网络", "第三章");
    expect(listResponse.status).toBe(401);
    expect(await listResponse.json()).toEqual({
      ok: false,
      error: "UNAUTHORIZED",
    });
    const postResponse = await postJson(batchOf("计算机网络", "第三章"));
    expect(postResponse.status).toBe(401);
    const deleteResponse = await del(crypto.randomUUID());
    expect(deleteResponse.status).toBe(401);
    const treeResponse = await getTree(new Request(TREE_BASE));
    expect(treeResponse.status).toBe(401);
  });

  it("非法入参:题型不在取值域 → 400 INVALID_INPUT + fieldErrors.questions", async () => {
    const userId = await makeUser("bad-type");
    signIn(userId);
    const response = await postJson(
      batchOf("计算机网络", "第三章", [
        { ...choiceQuestion, type: "fill_blank" },
      ]),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      error: "INVALID_INPUT",
      fieldErrors: { questions: "bank.error.invalidType" },
    });
  });

  it("非法入参:选择题缺选项 → 400 + optionsRequired key", async () => {
    const userId = await makeUser("no-options");
    signIn(userId);
    const response = await postJson(
      batchOf("计算机网络", "第三章", [{ ...choiceQuestion, options: null }]),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      error: "INVALID_INPUT",
      fieldErrors: { questions: "bank.error.optionsRequired" },
    });
  });

  it("非法入参:选择题答案不在选项中 → 400 + answerNotInOptions key", async () => {
    const userId = await makeUser("bad-answer");
    signIn(userId);
    const response = await postJson(
      batchOf("计算机网络", "第三章", [
        { ...choiceQuestion, answer: "四次挥手" },
      ]),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      error: "INVALID_INPUT",
      fieldErrors: { questions: "bank.error.answerNotInOptions" },
    });
  });

  it("非法入参:判断题答案非对/错 → 400 + invalidTrueFalseAnswer key", async () => {
    const userId = await makeUser("bad-tf");
    signIn(userId);
    const response = await postJson(
      batchOf("计算机网络", "第三章", [
        { ...trueFalseQuestion, answer: "正确" },
      ]),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      error: "INVALID_INPUT",
      fieldErrors: { questions: "bank.error.invalidTrueFalseAnswer" },
    });
  });

  it("非法入参:简答题缺答案要点 → 400 + keyPointsRequired key", async () => {
    const userId = await makeUser("no-kp");
    signIn(userId);
    const response = await postJson(
      batchOf("计算机网络", "第三章", [
        { ...shortAnswerQuestion, keyPoints: null },
      ]),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      error: "INVALID_INPUT",
      fieldErrors: { questions: "bank.error.keyPointsRequired" },
    });
  });

  it("非法入参:空批次与超上限批次(51 题) → 400 + emptyBatch/batchTooLarge key", async () => {
    const userId = await makeUser("bad-batch");
    signIn(userId);
    const emptyResponse = await postJson(batchOf("计算机网络", "第三章", []));
    expect(emptyResponse.status).toBe(400);
    expect(await emptyResponse.json()).toEqual({
      ok: false,
      error: "INVALID_INPUT",
      fieldErrors: { questions: "bank.error.emptyBatch" },
    });
    const overResponse = await postJson(
      batchOf(
        "计算机网络",
        "第三章",
        Array.from({ length: 51 }, () => trueFalseQuestion),
      ),
    );
    expect(overResponse.status).toBe(400);
    expect(await overResponse.json()).toEqual({
      ok: false,
      error: "INVALID_INPUT",
      fieldErrors: { questions: "bank.error.batchTooLarge" },
    });
  });

  it("非法入参拒绝后题库零残留:裸读该账号无任何题目行", async () => {
    const userId = await makeUser("no-residue");
    signIn(userId);
    await postJson(
      batchOf("计算机网络", "第三章", [
        { ...choiceQuestion, answer: "四次挥手" },
      ]),
    );
    expect(await questionsOf(userId)).toHaveLength(0);
  });

  it("合法整批入库:200 读回入库数量,裸读三题型行字段与属主完整", async () => {
    const userId = await makeUser("create");
    signIn(userId);

    const postResponse = await postJson(batchOf("计算机网络", "第三章"));
    expect(postResponse.status).toBe(200);
    const postBody = (await postResponse.json()) as {
      ok: boolean;
      data: { insertedCount: number };
    };
    expect(postBody.ok).toBe(true);
    expect(postBody.data.insertedCount).toBe(3);

    const rows = await questionsOf(userId);
    expect(rows).toHaveLength(3);
    const choiceRow = rows.find((row) => row.stem === choiceQuestion.stem);
    expect(choiceRow).toMatchObject({
      userId,
      questionType: "choice",
      subject: "计算机网络",
      chapter: "第三章",
      options: choiceQuestion.options,
      answer: "SYN→SYN-ACK→ACK",
      keyPoints: null,
    });
    const shortAnswerRow = rows.find(
      (row) => row.stem === shortAnswerQuestion.stem,
    );
    expect(shortAnswerRow).toMatchObject({
      questionType: "short_answer",
      keyPoints: shortAnswerQuestion.keyPoints,
    });
  });

  it("章节读与空态:读回该章题目过响应契约 schema,无题章节返回空数组", async () => {
    const userId = await makeUser("read");
    signIn(userId);
    await postJson(batchOf("计算机网络", "第三章"));

    const listResponse = await getQuestions("计算机网络", "第三章");
    expect(listResponse.status).toBe(200);
    const listBody = (await listResponse.json()) as {
      ok: boolean;
      data: unknown[];
    };
    expect(listBody.ok).toBe(true);
    const parsed = z.array(bankQuestionViewSchema).parse(listBody.data);
    expect(parsed.map((question) => question.stem).sort()).toEqual(
      [
        choiceQuestion.stem,
        trueFalseQuestion.stem,
        shortAnswerQuestion.stem,
      ].sort(),
    );

    const emptyResponse = await getQuestions("计算机网络", "第四章");
    expect(emptyResponse.status).toBe(200);
    const emptyBody = (await emptyResponse.json()) as {
      ok: boolean;
      data: unknown[];
    };
    expect(emptyBody.ok).toBe(true);
    expect(emptyBody.data).toEqual([]);
  });

  it("追加不覆盖:同科目章节二次出题,旧题行原样保留、仅新增", async () => {
    const userId = await makeUser("append");
    signIn(userId);
    await postJson(batchOf("计算机网络", "第三章"));
    const before = await questionsOf(userId);
    const beforeIds = before.map((row) => row.id).sort();

    const secondResponse = await postJson(batchOf("计算机网络", "第三章"));
    expect(secondResponse.status).toBe(200);

    const after = await questionsOf(userId);
    expect(after).toHaveLength(before.length + 3);
    const afterIds = after.map((row) => row.id).sort();
    for (const beforeId of beforeIds) {
      expect(afterIds).toContain(beforeId);
    }
  });

  it("分组索引:两科目各自聚合章节计数,仅统计本人题目", async () => {
    const userId = await makeUser("tree");
    signIn(userId);
    await postJson(batchOf("计算机网络", "第三章"));
    await postJson(batchOf("计算机网络", "第三章"));
    await postJson(batchOf("操作系统", "第二章"));

    const treeResponse = await getTree(new Request(TREE_BASE));
    expect(treeResponse.status).toBe(200);
    const treeBody = (await treeResponse.json()) as {
      ok: boolean;
      data: {
        subject: string;
        chapters: { chapter: string; count: number }[];
      }[];
    };
    expect(treeBody.ok).toBe(true);
    const subjects = treeBody.data.sort((a, b) =>
      a.subject.localeCompare(b.subject),
    );
    expect(subjects.map((subject) => subject.subject)).toEqual([
      "操作系统",
      "计算机网络",
    ]);
    const network = subjects.find((s) => s.subject === "计算机网络")!;
    expect(network.chapters).toEqual([{ chapter: "第三章", count: 6 }]);
  });

  it("读隔离:甲出的题乙不可见,乙空态", async () => {
    const [userA, userB] = await Promise.all([
      makeUser("iso-a"),
      makeUser("iso-b"),
    ]);
    signIn(userA);
    await postJson(batchOf("计算机网络", "第三章"));

    signIn(userB);
    const bodyB = (await (
      await getQuestions("计算机网络", "第三章")
    ).json()) as { ok: boolean; data: unknown[] };
    expect(bodyB.data).toEqual([]);
  });

  it("清除未命中 id:DELETE 随机 id → 404 NOT_FOUND", async () => {
    const userId = await makeUser("miss");
    signIn(userId);
    const deleteResponse = await del(crypto.randomUUID());
    expect(deleteResponse.status).toBe(404);
    expect(await deleteResponse.json()).toEqual({
      ok: false,
      error: "NOT_FOUND",
    });
  });

  it("越权清除:乙会话删甲的题目 → 404 NOT_FOUND,甲题目原样", async () => {
    const [userA, userB] = await Promise.all([
      makeUser("ow-a"),
      makeUser("ow-b"),
    ]);
    signIn(userA);
    const postResponse = await postJson(batchOf("计算机网络", "第三章"));
    expect(postResponse.status).toBe(200);
    const ownRows = await questionsOf(userA);
    expect(ownRows).toHaveLength(3);
    const targetId = ownRows[0]!.id;

    signIn(userB);
    const deleteResponse = await del(targetId);
    expect(deleteResponse.status).toBe(404);

    const rowsAfter = await questionsOf(userA);
    expect(rowsAfter).toHaveLength(3);
    expect(rowsAfter.map((row) => row.id).sort()).toContain(targetId);
  });

  it("合法清除:DELETE → 200 且裸读行消失", async () => {
    const userId = await makeUser("delete");
    signIn(userId);
    await postJson(batchOf("计算机网络", "第三章"));
    const rows = await questionsOf(userId);
    const targetId = rows[0]!.id;

    const deleteResponse = await del(targetId);
    expect(deleteResponse.status).toBe(200);

    const rowsAfter = await questionsOf(userId);
    expect(rowsAfter).toHaveLength(2);
    expect(rowsAfter.map((row) => row.id)).not.toContain(targetId);
  });

  it("读参数缺科目:GET questions 缺 subject → 400 + fieldErrors.subject", async () => {
    const userId = await makeUser("missing-subject");
    signIn(userId);
    const response = await GET(
      new Request(`${QUESTIONS_BASE}?chapter=${encodeURIComponent("第三章")}`),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      error: "INVALID_INPUT",
      fieldErrors: { subject: "bank.error.subjectRequired" },
    });
  });
});
