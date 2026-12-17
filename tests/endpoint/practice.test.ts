/**
 * /api/practice 练习端点接口测试:直接调用 route handler(Request →
 * Response),真实 Postgres(compose.dev.yaml)。getCurrentSession 依赖
 * 请求上下文,以 vi.mock 桩接(逐例重置)。断言以 HTTP 状态码 + body
 * 判别;进度/错题落库以裸读 practice_progress / practice_wrong_record
 * 表为期望来源(禁由被测查询层推导);wire 全形状契约经响应契约 schema
 * 复验收口。场景编号对照 design 场景表(E-1/A-x/X-x)。
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

import { GET as getProgressRoute } from "@/app/api/practice/progress/route";
import { POST as postAnswerRoute } from "@/app/api/practice/answer/route";
import { POST as postSkipRoute } from "@/app/api/practice/skip/route";
import { POST as postStartRoute } from "@/app/api/practice/start/route";
import { API_ROUTES } from "@/config/routes";
import { practiceProgressViewSchema } from "@/feature/practice/validation";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { db } from "@/config/db";
import {
  bankQuestion,
  practiceProgress,
  practiceWrongRecord,
  user,
} from "@/db/schema";

const PROGRESS_BASE = `http://localhost${API_ROUTES.practiceProgress}`;
const START_BASE = `http://localhost${API_ROUTES.practiceStart}`;
const ANSWER_BASE = `http://localhost${API_ROUTES.practiceAnswer}`;
const SKIP_BASE = `http://localhost${API_ROUTES.practiceSkip}`;

const SUBJECT = "计算机网络";
const CHAPTER = "第三章";

afterAll(async () => {
  await db.$client.end();
});

beforeEach(() => {
  getCurrentSessionMock.mockReset();
});

/** 会话桩:返回登录态(userId 由测试指定)。 */
function signIn(userId: string): void {
  const session: AuthSession = {
    user: { id: userId, name: "practice", username: "practice", role: "user" },
    session: { id: "s1", userId, expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
}

/** 直插 user 行造号(前置造号不是断言目标)。 */
async function makeUser(tag: string): Promise<string> {
  const id = `practice-${tag}-${crypto.randomUUID().slice(0, 8)}`;
  await db.insert(user).values({
    id,
    name: `练习接口-${tag}`,
    email: `${id}@practice.ent.invalid`,
    username: id,
    agreementVersion: "v1",
    agreedAt: new Date(),
  });
  return id;
}

/** 直插题库题目行(前置造数,判定靶子)。 */
async function seedQuestion(
  userId: string,
  overrides: Partial<typeof bankQuestion.$inferInsert> = {},
): Promise<typeof bankQuestion.$inferSelect> {
  const [row] = await db
    .insert(bankQuestion)
    .values({
      userId,
      questionType: "choice",
      stem: "OSI 参考模型共分为几层?",
      options: ["四层", "七层"],
      answer: "七层",
      keyPoints: null,
      subject: SUBJECT,
      chapter: CHAPTER,
      ...overrides,
    })
    .returning();
  return row!;
}

/** 裸读进度/错题表作期望来源(期望值独立于被测查询层)。 */
function progressRowsOf(userId: string) {
  return db
    .select()
    .from(practiceProgress)
    .where(eq(practiceProgress.userId, userId));
}

function wrongRowsOf(userId: string) {
  return db
    .select()
    .from(practiceWrongRecord)
    .where(eq(practiceWrongRecord.userId, userId));
}

function postJson(base: string, body: unknown): Promise<Response> {
  return (
    base === START_BASE
      ? postStartRoute
      : base === ANSWER_BASE
        ? postAnswerRoute
        : postSkipRoute
  )(
    new Request(base, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

function getProgress(subject: string, chapter: string): Promise<Response> {
  return getProgressRoute(
    new Request(
      `${PROGRESS_BASE}?subject=${encodeURIComponent(subject)}&chapter=${encodeURIComponent(chapter)}`,
    ),
  );
}

const SCOPE = { subject: SUBJECT, chapter: CHAPTER };

describe("/api/practice(tests/endpoint/practice)", () => {
  it("无会话:进度读/开始/作答/跳题各归一 UNAUTHORIZED(401)【X-2】", async () => {
    getCurrentSessionMock.mockResolvedValue(null);
    const progress = await getProgress(SUBJECT, CHAPTER);
    expect(progress.status).toBe(401);
    expect(await progress.json()).toEqual({ ok: false, error: "UNAUTHORIZED" });
    const start = await postJson(START_BASE, SCOPE);
    expect(start.status).toBe(401);
    const answer = await postJson(ANSWER_BASE, {
      ...SCOPE,
      questionId: "q1",
      userAnswer: "七层",
    });
    expect(answer.status).toBe(401);
    const skip = await postJson(SKIP_BASE, { ...SCOPE, questionId: "q1" });
    expect(skip.status).toBe(401);
  });

  it("非法入参:作答缺 userAnswer / questionId 超长 → 400 + practice.error 字段键【X-3】", async () => {
    const userId = await makeUser("bad-input");
    signIn(userId);
    const noAnswer = await postJson(ANSWER_BASE, {
      ...SCOPE,
      questionId: "q1",
    });
    expect(noAnswer.status).toBe(400);
    expect(await noAnswer.json()).toEqual({
      ok: false,
      error: "INVALID_INPUT",
      fieldErrors: { userAnswer: "practice.error.userAnswerRequired" },
    });
    const longId = await postJson(ANSWER_BASE, {
      ...SCOPE,
      questionId: "q".repeat(65),
      userAnswer: "七层",
    });
    expect(longId.status).toBe(400);
    expect(await longId.json()).toEqual({
      ok: false,
      error: "INVALID_INPUT",
      fieldErrors: { questionId: "practice.error.questionIdInvalid" },
    });
  });

  it("非法入参:进度读缺 subject → 400 + fieldErrors.subject【X-3】", async () => {
    const userId = await makeUser("bad-query");
    signIn(userId);
    const response = await getProgressRoute(
      new Request(`${PROGRESS_BASE}?chapter=${encodeURIComponent(CHAPTER)}`),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      error: "INVALID_INPUT",
      fieldErrors: { subject: "bank.error.subjectRequired" },
    });
  });

  it("空章开始练习 → 拒绝 PRACTICE_CHAPTER_EMPTY(404),无进度行残留【A-1】", async () => {
    const userId = await makeUser("empty-chapter");
    signIn(userId);
    const response = await postJson(START_BASE, {
      subject: "计算机网络",
      chapter: "不存在的章节",
    });
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      ok: false,
      error: "PRACTICE_CHAPTER_EMPTY",
    });
    expect(await progressRowsOf(userId)).toHaveLength(0);
  });

  it("首次开始练习:建单行进度,200 返回进行中空视图且过响应契约 schema【E-1/A-2】", async () => {
    const userId = await makeUser("start");
    signIn(userId);
    await seedQuestion(userId);
    await seedQuestion(userId, {
      questionType: "true_false",
      stem: "UDP 是面向连接的传输层协议。",
      options: null,
      answer: "错",
    });

    const response = await postJson(START_BASE, SCOPE);
    expect(response.status).toBe(200);
    const body = (await response.json()) as { ok: boolean; data: unknown };
    expect(body.ok).toBe(true);
    const view = practiceProgressViewSchema.parse(body.data);
    expect(view).toEqual({ status: "in_progress", answered: [], skipped: [] });

    const rows = await progressRowsOf(userId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      userId,
      subject: SUBJECT,
      chapter: CHAPTER,
      status: "in_progress",
      answered: [],
      skipped: [],
    });
  });

  it("续作:作答一题后再开始 → 返回既有进度,进度行仍单行【A-2】", async () => {
    const userId = await makeUser("resume");
    signIn(userId);
    const question = await seedQuestion(userId);
    // 客观题在库 ≥ 2,首答不判完成,续作口径才可达(完成口径裁定 A)
    await seedQuestion(userId, {
      stem: "备用客观题。",
      options: ["甲", "乙"],
      answer: "甲",
    });
    await postJson(START_BASE, SCOPE);
    await postJson(ANSWER_BASE, {
      ...SCOPE,
      questionId: question.id,
      userAnswer: "七层",
    });

    const response = await postJson(START_BASE, SCOPE);
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      ok: boolean;
      data: { status: string; answered: { questionId: string }[] };
    };
    expect(body.data.status).toBe("in_progress");
    expect(body.data.answered).toEqual([
      { questionId: question.id, result: "correct" },
    ]);
    expect(await progressRowsOf(userId)).toHaveLength(1);
  });

  it("已完成轮再开始 → 重置新一轮:视图空、上轮已答不带入【A-3】", async () => {
    const userId = await makeUser("reset");
    signIn(userId);
    const question = await seedQuestion(userId);
    await db.insert(practiceProgress).values({
      userId,
      subject: SUBJECT,
      chapter: CHAPTER,
      status: "completed",
      answered: [{ questionId: question.id, result: "wrong" }],
      skipped: [],
    });

    const response = await postJson(START_BASE, SCOPE);
    expect(response.status).toBe(200);
    const body = (await response.json()) as { ok: boolean; data: unknown };
    const view = practiceProgressViewSchema.parse(body.data);
    expect(view).toEqual({ status: "in_progress", answered: [], skipped: [] });
  });

  it("答对:200 回执 correct + 正确答案,进度逐题落定,错题零写入【E-1/A-6】", async () => {
    const userId = await makeUser("correct");
    signIn(userId);
    const question = await seedQuestion(userId);
    // 客观题在库 ≥ 2,首答不判完成,轮保持进行中(完成口径裁定 A)
    await seedQuestion(userId, {
      stem: "备用客观题。",
      options: ["甲", "乙"],
      answer: "甲",
    });
    await postJson(START_BASE, SCOPE);

    const response = await postJson(ANSWER_BASE, {
      ...SCOPE,
      questionId: question.id,
      userAnswer: "七层",
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      ok: boolean;
      data: {
        questionId: string;
        result: string;
        correctAnswer: string;
        status: string;
      };
    };
    expect(body.data).toEqual({
      questionId: question.id,
      result: "correct",
      correctAnswer: "七层",
      status: "in_progress",
    });

    const rows = await progressRowsOf(userId);
    expect(rows[0]!.answered).toEqual([
      { questionId: question.id, result: "correct" },
    ]);
    expect(await wrongRowsOf(userId)).toHaveLength(0);
  });

  it("答错:回执 wrong,错题记录逐次写入且快照字段完整(库内回读)【A-5】", async () => {
    const userId = await makeUser("wrong");
    signIn(userId);
    const question = await seedQuestion(userId);
    await postJson(START_BASE, SCOPE);

    const response = await postJson(ANSWER_BASE, {
      ...SCOPE,
      questionId: question.id,
      userAnswer: "四层",
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      ok: boolean;
      data: { result: string };
    };
    expect(body.data.result).toBe("wrong");

    const rows = await wrongRowsOf(userId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      userId,
      questionId: question.id,
      questionType: "choice",
      stem: "OSI 参考模型共分为几层?",
      options: ["四层", "七层"],
      answer: "七层",
      userAnswer: "四层",
      subject: SUBJECT,
      chapter: CHAPTER,
    });
    const progress = await progressRowsOf(userId);
    expect(progress[0]!.answered).toEqual([
      { questionId: question.id, result: "wrong" },
    ]);
  });

  it("同题重复提交 → 拒绝 PRACTICE_ALREADY_JUDGED(409),进度与错题零变更【X-5】", async () => {
    const userId = await makeUser("dup");
    signIn(userId);
    const question = await seedQuestion(userId);
    // 客观题在库 ≥ 2,首答不判完成,重复提交才可达 BR-04 拒绝(完成口径裁定 A)
    await seedQuestion(userId, {
      stem: "备用客观题。",
      options: ["甲", "乙"],
      answer: "甲",
    });
    await postJson(START_BASE, SCOPE);
    await postJson(ANSWER_BASE, {
      ...SCOPE,
      questionId: question.id,
      userAnswer: "七层",
    });

    const response = await postJson(ANSWER_BASE, {
      ...SCOPE,
      questionId: question.id,
      userAnswer: "四层",
    });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      ok: false,
      error: "PRACTICE_ALREADY_JUDGED",
    });
    const progress = await progressRowsOf(userId);
    expect(progress[0]!.answered).toHaveLength(1);
    expect(await wrongRowsOf(userId)).toHaveLength(0);
  });

  it("在库题全部判定 → 回执与库行轮状态转 completed【E-1】", async () => {
    const userId = await makeUser("complete");
    signIn(userId);
    const q1 = await seedQuestion(userId);
    const q2 = await seedQuestion(userId, {
      questionType: "true_false",
      stem: "UDP 是面向连接的传输层协议。",
      options: null,
      answer: "错",
    });
    await postJson(START_BASE, SCOPE);
    await postJson(ANSWER_BASE, {
      ...SCOPE,
      questionId: q1.id,
      userAnswer: "七层",
    });

    const response = await postJson(ANSWER_BASE, {
      ...SCOPE,
      questionId: q2.id,
      userAnswer: "错",
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      ok: boolean;
      data: { status: string };
    };
    expect(body.data.status).toBe("completed");
    const rows = await progressRowsOf(userId);
    expect(rows[0]!.status).toBe("completed");
  });

  it("章内简答题计入完成口径:仅答完客观题仍 in_progress【E-1/BR-08】", async () => {
    const userId = await makeUser("short-not-count");
    signIn(userId);
    const choice = await seedQuestion(userId);
    await seedQuestion(userId, {
      questionType: "short_answer",
      stem: "简述进程与线程的区别。",
      options: null,
      answer: "进程是资源分配的基本单位。",
      keyPoints: ["资源分配"],
    });
    await postJson(START_BASE, SCOPE);

    const response = await postJson(ANSWER_BASE, {
      ...SCOPE,
      questionId: choice.id,
      userAnswer: "七层",
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      ok: boolean;
      data: { status: string };
    };
    expect(body.data.status).toBe("in_progress");
  });

  it("对简答题提交判定 → 拒绝 INVALID_INPUT(BR-02)", async () => {
    const userId = await makeUser("short-answer");
    signIn(userId);
    const shortAnswer = await seedQuestion(userId, {
      questionType: "short_answer",
      stem: "简述进程与线程的区别。",
      options: null,
      answer: "进程是资源分配的基本单位。",
      keyPoints: ["资源分配"],
    });
    await postJson(START_BASE, SCOPE);

    const response = await postJson(ANSWER_BASE, {
      ...SCOPE,
      questionId: shortAnswer.id,
      userAnswer: "任意作答",
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      error: "INVALID_INPUT",
      fieldErrors: {},
    });
  });

  it("completed 后作答与跳题均拒绝 PRACTICE_ROUND_COMPLETED(409)【X-6】", async () => {
    const userId = await makeUser("round-done");
    signIn(userId);
    const question = await seedQuestion(userId);
    await db.insert(practiceProgress).values({
      userId,
      subject: SUBJECT,
      chapter: CHAPTER,
      status: "completed",
      answered: [{ questionId: question.id, result: "correct" }],
      skipped: [],
    });

    const answer = await postJson(ANSWER_BASE, {
      ...SCOPE,
      questionId: question.id,
      userAnswer: "七层",
    });
    expect(answer.status).toBe(409);
    expect(await answer.json()).toEqual({
      ok: false,
      error: "PRACTICE_ROUND_COMPLETED",
    });
    const skip = await postJson(SKIP_BASE, {
      ...SCOPE,
      questionId: question.id,
    });
    expect(skip.status).toBe(409);
  });

  it("跳题:skipped 追加、重复跳题幂等单条,不判定不记录【A-4】", async () => {
    const userId = await makeUser("skip");
    signIn(userId);
    const question = await seedQuestion(userId);
    await postJson(START_BASE, SCOPE);

    const first = await postJson(SKIP_BASE, {
      ...SCOPE,
      questionId: question.id,
    });
    expect(first.status).toBe(200);
    const second = await postJson(SKIP_BASE, {
      ...SCOPE,
      questionId: question.id,
    });
    expect(second.status).toBe(200);

    const rows = await progressRowsOf(userId);
    expect(rows[0]!.skipped).toEqual([question.id]);
    expect(rows[0]!.answered).toEqual([]);
    expect(await wrongRowsOf(userId)).toHaveLength(0);
  });

  it("提交已删题目 → 404 NOT_FOUND,进度与错题零变更【X-4】", async () => {
    const userId = await makeUser("deleted");
    signIn(userId);
    const question = await seedQuestion(userId);
    await postJson(START_BASE, SCOPE);
    await db.delete(bankQuestion).where(eq(bankQuestion.id, question.id));

    const response = await postJson(ANSWER_BASE, {
      ...SCOPE,
      questionId: question.id,
      userAnswer: "七层",
    });
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ ok: false, error: "NOT_FOUND" });

    const progress = await progressRowsOf(userId);
    expect(progress[0]!.answered).toEqual([]);
    expect(await wrongRowsOf(userId)).toHaveLength(0);
  });

  it("越权作答:乙对甲的题提交 → 404 NOT_FOUND,甲进度与错题原样【越权直证】", async () => {
    const [userA, userB] = await Promise.all([
      makeUser("ow-a"),
      makeUser("ow-b"),
    ]);
    signIn(userA);
    const question = await seedQuestion(userA);
    await postJson(START_BASE, SCOPE);

    signIn(userB);
    const response = await postJson(ANSWER_BASE, {
      ...SCOPE,
      questionId: question.id,
      userAnswer: "七层",
    });
    expect(response.status).toBe(404);

    const progressA = await progressRowsOf(userA);
    expect(progressA).toHaveLength(1);
    expect(progressA[0]!.answered).toEqual([]);
    expect(await wrongRowsOf(userA)).toHaveLength(0);
    expect(await progressRowsOf(userB)).toHaveLength(0);
  });

  it("读进度:无记录 → data null;有记录 → 过响应契约 schema 且读隔离(乙读甲为 null)【A-2】", async () => {
    const [userA, userB] = await Promise.all([
      makeUser("read-a"),
      makeUser("read-b"),
    ]);
    signIn(userA);
    const question = await seedQuestion(userA);
    await postJson(START_BASE, SCOPE);
    await postJson(ANSWER_BASE, {
      ...SCOPE,
      questionId: question.id,
      userAnswer: "四层",
    });

    const own = await getProgress(SUBJECT, CHAPTER);
    expect(own.status).toBe(200);
    const ownBody = (await own.json()) as { ok: boolean; data: unknown };
    const view = practiceProgressViewSchema.parse(ownBody.data);
    expect(view.answered).toEqual([
      { questionId: question.id, result: "wrong" },
    ]);

    signIn(userB);
    const other = await getProgress(SUBJECT, CHAPTER);
    expect(other.status).toBe(200);
    const otherBody = (await other.json()) as { ok: boolean; data: unknown };
    expect(otherBody.data).toBeNull();
  });

  it("并发双作答 → 均 200,进度行 answered 与完成序无关(单行后写覆盖语义,D-08)【X-8】", async () => {
    const userId = await makeUser("concurrent-answer");
    signIn(userId);
    const q1 = await seedQuestion(userId);
    const q2 = await seedQuestion(userId, {
      questionType: "true_false",
      stem: "UDP 是面向连接的传输层协议。",
      options: null,
      answer: "错",
    });
    await postJson(START_BASE, SCOPE);

    const [r1, r2] = await Promise.all([
      postJson(ANSWER_BASE, {
        ...SCOPE,
        questionId: q1.id,
        userAnswer: "七层",
      }),
      postJson(ANSWER_BASE, { ...SCOPE, questionId: q2.id, userAnswer: "错" }),
    ]);
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);

    const rows = await progressRowsOf(userId);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.answered.length).toBeGreaterThanOrEqual(1);
  });

  it("并发双开始 → 均 200 且进度仍单行(唯一约束兜底)【X-9】", async () => {
    const userId = await makeUser("concurrent");
    signIn(userId);
    await seedQuestion(userId);

    const [r1, r2] = await Promise.all([
      postJson(START_BASE, SCOPE),
      postJson(START_BASE, SCOPE),
    ]);
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(await progressRowsOf(userId)).toHaveLength(1);
  });
});
