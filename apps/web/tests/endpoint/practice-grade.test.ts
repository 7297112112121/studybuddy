/**
 * /api/practice/grade 简答批改端点接口测试(AXY-46):直接调用 route
 * handler(Request → Response),真实 Postgres(compose.dev.yaml)。
 * getCurrentSession 依赖请求上下文以 vi.mock 桩接(逐例重置);AI 批改
 * 与模型配置解析为下游 AI 服务依赖(禁真实模型 API),桩接在
 * agent-client / model-config 边界(agent 清单解析同边界),批改绑定
 * 解析桩接在 agent-publish 用例边界(AXY-51),逐例重置。
 * 进度/错题落库以裸读
 * practice_progress / practice_wrong_record 表为期望来源;wire 全形状
 * 契约经响应契约 schema 复验收口。场景编号对照 implementation-design
 * 场景表(S-x)。
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const {
  getCurrentSessionMock,
  aiGradingMock,
  modelConfigMock,
  listAgentsMock,
  resolveGradingTargetMock,
} = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
  aiGradingMock: vi.fn(),
  modelConfigMock: vi.fn(),
  listAgentsMock: vi.fn(),
  resolveGradingTargetMock: vi.fn(),
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

vi.mock(
  "@/feature/model-config/application/usecases/queries",
  async (importOriginal) => ({
    ...(await importOriginal<Record<string, unknown>>()),
    getChatSessionModelConfig: modelConfigMock,
  }),
);

vi.mock("@/share/ai/agent-client", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  gradeShortAnswerViaAgent: aiGradingMock,
  listAgents: listAgentsMock,
}));

vi.mock(
  "@/feature/agent-publish/application/usecases/service",
  async (importOriginal) => ({
    ...(await importOriginal<Record<string, unknown>>()),
    resolveGradingTarget: resolveGradingTargetMock,
  }),
);

import { POST as postGradeRoute } from "@/app/api/practice/grade/route";
import { POST as postStartRoute } from "@/app/api/practice/start/route";
import { API_ROUTES } from "@/config/routes";
import { practiceGradeResultSchema } from "@/feature/practice/validation";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { db } from "@/config/db";
import {
  bankQuestion,
  practiceProgress,
  practiceWrongRecord,
  user,
} from "@/db/schema";

const GRADE_BASE = `http://localhost${API_ROUTES.practiceGrade}`;
const START_BASE = `http://localhost${API_ROUTES.practiceStart}`;

const SUBJECT = "计算机网络";
const CHAPTER = "第三章";
const SCOPE = { subject: SUBJECT, chapter: CHAPTER };

const MODEL_CONFIG = {
  providerType: "openai",
  credentialId: "cred-practice-grading",
  model: "grading-model-x",
};

afterAll(async () => {
  await db.$client.end();
});

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  aiGradingMock.mockReset();
  modelConfigMock.mockReset();
  listAgentsMock.mockReset();
  resolveGradingTargetMock.mockReset();
  modelConfigMock.mockResolvedValue(MODEL_CONFIG);
  resolveGradingTargetMock.mockResolvedValue({
    state: "bound",
    agentId: "agent-latest",
    modelConfig: MODEL_CONFIG,
  });
  listAgentsMock.mockResolvedValue([
    { id: "agent-latest", name: "practice", createdAt: "2026-12-17T00:00:00Z" },
  ]);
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
  const id = `practice-grade-${tag}-${crypto.randomUUID().slice(0, 8)}`;
  await db.insert(user).values({
    id,
    name: `批改接口-${tag}`,
    email: `${id}@practice-grade.ent.invalid`,
    username: id,
    agreementVersion: "v1",
    agreedAt: new Date(),
  });
  return id;
}

/** 直插简答题(批改靶子,答案要点承载批改输入契约)。 */
async function seedShortAnswer(
  userId: string,
  overrides: Partial<typeof bankQuestion.$inferInsert> = {},
): Promise<typeof bankQuestion.$inferSelect> {
  const [row] = await db
    .insert(bankQuestion)
    .values({
      userId,
      questionType: "short_answer",
      stem: "简述 OSI 参考模型的分层结构。",
      options: null,
      answer: "共七层,自下而上为物理层到应用层。",
      keyPoints: ["要点A:七层结构", "要点B:自下而上排序"],
      subject: SUBJECT,
      chapter: CHAPTER,
      ...overrides,
    })
    .returning();
  return row!;
}

/** 直插客观题(混合章前置;当前实现发起口径只计客观题,简答批改前置造数)。 */
async function seedChoice(userId: string): Promise<void> {
  await db.insert(bankQuestion).values({
    userId,
    questionType: "choice",
    stem: "OSI 参考模型共分为几层?",
    options: ["四层", "七层"],
    answer: "七层",
    keyPoints: null,
    subject: SUBJECT,
    chapter: CHAPTER,
  });
}

/** 直插进度行(前置造数,批改落定靶子)。 */
async function seedProgress(userId: string): Promise<void> {
  await db.insert(practiceProgress).values({
    userId,
    subject: SUBJECT,
    chapter: CHAPTER,
    status: "in_progress",
    answered: [],
    skipped: [],
  });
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
  return postGradeRoute(
    new Request(base, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

describe("POST /api/practice/grade(简答批改)", () => {
  it("批改=答对:全部要点答上 → correct 落定,不写错题【S-04】", async () => {
    const userId = await makeUser("correct");
    signIn(userId);
    const question = await seedShortAnswer(userId);
    await seedChoice(userId);
    const start = await postStartRoute(
      new Request(START_BASE, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(SCOPE),
      }),
    );
    expect(start.status).toBe(200);

    aiGradingMock.mockResolvedValue({
      points: [
        {
          answered: true,
          pointText: "要点A:七层结构",
          comment: "已答上,表述清晰。",
        },
        {
          answered: true,
          pointText: "要点B:自下而上排序",
          comment: "已答上。",
        },
      ],
    });
    const response = await postJson(GRADE_BASE, {
      ...SCOPE,
      questionId: question.id,
      answer: "OSI 共七层,自下而上从物理层到应用层。",
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as { ok: boolean; data: unknown };
    expect(body.ok).toBe(true);
    const view = practiceGradeResultSchema.parse(body.data);
    expect(view.result).toBe("correct");
    expect(view.points).toHaveLength(2);
    expect(await wrongRowsOf(userId)).toHaveLength(0);
  });

  it("批改=未答全:partial 落定并写错题(含要点快照/AI 判定/未答上要点)【S-02】", async () => {
    const userId = await makeUser("partial");
    signIn(userId);
    const question = await seedShortAnswer(userId);
    await seedChoice(userId);
    await seedProgress(userId);

    aiGradingMock.mockResolvedValue({
      points: [
        {
          answered: true,
          pointText: "要点A:七层结构",
          comment: "已答上,表述清晰。",
        },
        {
          answered: false,
          pointText: "要点B:自下而上排序",
          comment: "未答上,需补充排序说明。",
        },
      ],
    });
    const response = await postJson(GRADE_BASE, {
      ...SCOPE,
      questionId: question.id,
      answer: "OSI 共七层。",
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as { ok: boolean; data: unknown };
    expect(body.ok).toBe(true);
    const view = practiceGradeResultSchema.parse(body.data);
    expect(view.result).toBe("partial");

    const wrongRows = await wrongRowsOf(userId);
    expect(wrongRows).toHaveLength(1);
    expect(wrongRows[0]!.questionId).toBe(question.id);
    expect(wrongRows[0]!.questionType).toBe("short_answer");
    expect(wrongRows[0]!.aiResult).toBe("partial");
    expect(wrongRows[0]!.keyPoints).toEqual([
      "要点A:七层结构",
      "要点B:自下而上排序",
    ]);
    expect(wrongRows[0]!.missedKeyPoints).toEqual(["要点B:自下而上排序"]);
    expect(wrongRows[0]!.userAnswer).toBe("OSI 共七层。");
  });

  it("批改=答错:全部要点未答上 → wrong 落定并写错题【S-03】", async () => {
    const userId = await makeUser("wrong");
    signIn(userId);
    const question = await seedShortAnswer(userId);
    await seedChoice(userId);
    await seedProgress(userId);

    aiGradingMock.mockResolvedValue({
      points: [
        { answered: false, pointText: "要点A:七层结构", comment: "未答上。" },
        {
          answered: false,
          pointText: "要点B:自下而上排序",
          comment: "未答上。",
        },
      ],
    });
    const response = await postJson(GRADE_BASE, {
      ...SCOPE,
      questionId: question.id,
      answer: "不知道。",
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as { ok: boolean; data: unknown };
    expect(body.ok).toBe(true);
    const view = practiceGradeResultSchema.parse(body.data);
    expect(view.result).toBe("wrong");
    const wrongRows = await wrongRowsOf(userId);
    expect(wrongRows).toHaveLength(1);
    expect(wrongRows[0]!.aiResult).toBe("wrong");
    expect(wrongRows[0]!.missedKeyPoints).toEqual([
      "要点A:七层结构",
      "要点B:自下而上排序",
    ]);
  });

  it("同题重复批改 → 409 PRACTICE_ALREADY_JUDGED,错题不重复追加【S-08】", async () => {
    const userId = await makeUser("repeat");
    signIn(userId);
    const question = await seedShortAnswer(userId);
    await seedChoice(userId);
    await seedProgress(userId);
    aiGradingMock.mockResolvedValue({
      points: [
        { answered: true, pointText: "要点A:七层结构", comment: "已答上。" },
      ],
    });
    const first = await postJson(GRADE_BASE, {
      ...SCOPE,
      questionId: question.id,
      answer: "OSI 共七层。",
    });
    expect(first.status).toBe(200);
    const second = await postJson(GRADE_BASE, {
      ...SCOPE,
      questionId: question.id,
      answer: "OSI 共七层。",
    });
    expect(second.status).toBe(409);
    expect(await second.json()).toEqual({
      ok: false,
      error: "PRACTICE_ALREADY_JUDGED",
    });
    expect(await wrongRowsOf(userId)).toHaveLength(0);
  });

  it("已完成轮提交批改 → 409 PRACTICE_ROUND_COMPLETED【S-07】", async () => {
    const userId = await makeUser("completed");
    signIn(userId);
    const question = await seedShortAnswer(userId);
    await db.insert(practiceProgress).values({
      userId,
      subject: SUBJECT,
      chapter: CHAPTER,
      status: "completed",
      answered: [],
      skipped: [],
    });
    const response = await postJson(GRADE_BASE, {
      ...SCOPE,
      questionId: question.id,
      answer: "OSI 共七层。",
    });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      ok: false,
      error: "PRACTICE_ROUND_COMPLETED",
    });
    expect(await wrongRowsOf(userId)).toHaveLength(0);
  });

  it("AI 批改失败 → 503 AI_GRADING_FAILED,进度与错题零落定【S-09】", async () => {
    const userId = await makeUser("ai-fail");
    signIn(userId);
    const question = await seedShortAnswer(userId);
    await seedChoice(userId);
    await seedProgress(userId);
    aiGradingMock.mockRejectedValue(new Error("AI_UNAVAILABLE"));

    const response = await postJson(GRADE_BASE, {
      ...SCOPE,
      questionId: question.id,
      answer: "OSI 共七层。",
    });
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      ok: false,
      error: "AI_GRADING_FAILED",
    });
    const progressRows = await progressRowsOf(userId);
    expect(progressRows[0]!.answered).toEqual([]);
    expect(await wrongRowsOf(userId)).toHaveLength(0);
  });

  it("题目不在库(他人题目引用)→ 404 NOT_FOUND,带库内回读零落定【S-12】", async () => {
    const owner = await makeUser("owner");
    const attacker = await makeUser("attacker");
    signIn(attacker);
    const question = await seedShortAnswer(owner);
    const response = await postJson(GRADE_BASE, {
      ...SCOPE,
      questionId: question.id,
      answer: "OSI 共七层。",
    });
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await progressRowsOf(attacker)).toHaveLength(0);
    expect(await wrongRowsOf(attacker)).toHaveLength(0);
    expect(await wrongRowsOf(owner)).toHaveLength(0);
  });

  it("仅简答题章发起练习 → 200 建进度(全题型口径,BR-07)【S-13】", async () => {
    const userId = await makeUser("short-only");
    signIn(userId);
    await seedShortAnswer(userId);
    const response = await postStartRoute(
      new Request(START_BASE, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(SCOPE),
      }),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { ok: boolean; data: unknown };
    expect(body.ok).toBe(true);
    expect(await progressRowsOf(userId)).toHaveLength(1);
  });

  it("混合轮批改唯一未判定题后 → 轮完成(全题型完成口径,BR-08)【S-01】", async () => {
    const userId = await makeUser("round-complete");
    signIn(userId);
    const question = await seedShortAnswer(userId);
    await seedChoice(userId);
    await seedProgress(userId);
    aiGradingMock.mockResolvedValue({
      points: [
        { answered: true, pointText: "要点A:七层结构", comment: "已答上。" },
      ],
    });
    // 客观题先行判定(主线前置,既有链路)
    const { POST: postAnswerRoute } = await import(
      "@/app/api/practice/answer/route"
    );
    const choice = await db
      .select()
      .from(bankQuestion)
      .where(eq(bankQuestion.userId, userId));
    const choiceRow = choice.find((row) => row.questionType === "choice")!;
    const answered = await postAnswerRoute(
      new Request(`http://localhost${API_ROUTES.practiceAnswer}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...SCOPE,
          questionId: choiceRow.id,
          userAnswer: "七层",
        }),
      }),
    );
    expect(answered.status).toBe(200);
    // 简答批改最后一题 → 轮完成
    const response = await postJson(GRADE_BASE, {
      ...SCOPE,
      questionId: question.id,
      answer: "OSI 共七层,自下而上从物理层到应用层。",
    });
    expect(response.status).toBe(200);
    const progressRows = await progressRowsOf(userId);
    expect(progressRows[0]!.status).toBe("completed");
  });
});
