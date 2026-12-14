/**
 * 运行用例层测试(归属校验/终态写入/截断/滚动淘汰,DB 与 Piston 相邻层以
 * 假体承接):越界归一未找到、结果视图映射、落库失败原样上抛(禁止吞异常)、
 * 保留条数超出淘汰最旧。DB 真实链路归接口轨(classroom-run.test.ts)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API_ERROR } from "@/config/error";
import { db } from "@/config/db";
import { runClassroomCode } from "@/feature/classroom/application/usecases/run";
import { CLASSROOM_RUN_OUTPUT_MAX } from "@/feature/classroom/validation";

const dbState = vi.hoisted(() => ({
  selectQueue: [] as unknown[][],
  insertedValues: null as unknown,
  deletedWhere: null as unknown,
}));

const pistonState = vi.hoisted(() => ({
  outcome: null as unknown,
  receivedInput: null as unknown,
}));

vi.mock("@/config/db", () => ({
  db: {
    select: vi.fn(() => {
      const rows = dbState.selectQueue.shift() ?? [];
      return {
        from: () => ({
          where: () => ({
            orderBy: async () => rows,
            limit: async () => rows,
          }),
          limit: async () => rows,
        }),
      };
    }),
    insert: vi.fn(() => ({
      values: (values: unknown) => ({
        returning: async () => {
          dbState.insertedValues = values;
          return [{ id: "r-new" }];
        },
      }),
    })),
    delete: vi.fn(() => ({
      where: (where: unknown) => {
        dbState.deletedWhere = where;
        return Promise.resolve();
      },
    })),
  },
}));

vi.mock("@/feature/classroom/infrastructure/piston-client", () => ({
  executeOnPiston: vi.fn((input: unknown) => {
    pistonState.receivedInput = input;
    return Promise.resolve(pistonState.outcome);
  }),
  PISTON_SERVICE_UNAVAILABLE: "service_unavailable",
}));

/** 名下代码行造数(归属校验命中)。 */
function codeRow(overrides?: Record<string, unknown>) {
  return { id: "c1", userId: "u1", ...overrides };
}

/** 运行记录行造数(滚动淘汰期望锚)。 */
function runRow(id: string, createdAt: Date) {
  return {
    id,
    codeId: "c1",
    language: "python",
    status: "completed",
    stdout: null,
    stderr: null,
    durationMs: 10,
    createdAt,
  };
}

/** Piston 完成臂出参造数。 */
function completedOutcome(overrides?: Record<string, unknown>) {
  return {
    status: "completed",
    stdout: "1",
    stderr: null,
    durationMs: 120,
    message: null,
    ...overrides,
  };
}

beforeEach(() => {
  dbState.selectQueue = [];
  dbState.insertedValues = null;
  dbState.deletedWhere = null;
  pistonState.outcome = completedOutcome();
  pistonState.receivedInput = null;
});

describe("runClassroomCode 运行用例", () => {
  it("归属校验:代码不存在或非本人份,归一未找到(NOT_FOUND)且不发起执行", async () => {
    dbState.selectQueue = [[]];

    await expect(
      runClassroomCode("u1", {
        codeId: "c-other",
        language: "python",
        content: "print(1)",
      }),
    ).rejects.toMatchObject({ code: API_ERROR.NOT_FOUND });
    expect(pistonState.receivedInput).toBeNull();
  });

  it("执行发起:内容快照原样进执行器,归属行语言与载荷语言一致执行", async () => {
    dbState.selectQueue = [[codeRow()]];
    dbState.selectQueue.push([]);

    const view = await runClassroomCode("u1", {
      codeId: "c1",
      language: "python",
      content: "print(1)",
    });

    expect(pistonState.receivedInput).toEqual({
      language: "python",
      content: "print(1)",
    });
    expect(view.status).toBe("completed");
    expect(view.stdout).toBe("1");
    expect(view.truncated).toBe(false);
  });

  it("终态写入:完成结果落库为终态记录(关联代码、语言、状态、输出、时长)", async () => {
    dbState.selectQueue = [[codeRow()]];
    dbState.selectQueue.push([]);

    await runClassroomCode("u1", {
      codeId: "c1",
      language: "python",
      content: "print(1)",
    });

    expect(dbState.insertedValues).toMatchObject({
      codeId: "c1",
      language: "python",
      status: "completed",
      stdout: "1",
      stderr: null,
      durationMs: 120,
    });
  });

  it("输出超限:stdout 截断至上限并标注 truncated", async () => {
    dbState.selectQueue = [[codeRow()]];
    dbState.selectQueue.push([]);
    pistonState.outcome = completedOutcome({
      stdout: "a".repeat(CLASSROOM_RUN_OUTPUT_MAX + 10),
    });

    const view = await runClassroomCode("u1", {
      codeId: "c1",
      language: "python",
      content: "print(1)",
    });

    expect(view.stdout?.length).toBe(CLASSROOM_RUN_OUTPUT_MAX);
    expect(view.truncated).toBe(true);
  });

  it("落库失败:原样上抛不吞异常(技术失败由切面归一,禁止业务层转译)", async () => {
    dbState.selectQueue = [[codeRow()]];
    dbState.selectQueue.push([]);
    vi.mocked(db.insert).mockImplementationOnce(() => {
      throw new Error("connection reset");
    });

    await expect(
      runClassroomCode("u1", {
        codeId: "c1",
        language: "python",
        content: "print(1)",
      }),
    ).rejects.toThrow("connection reset");
  });

  it("滚动淘汰:保留条数超出上限,删除最旧记录", async () => {
    dbState.selectQueue = [[codeRow()]];
    const oldest = new Date("2026-12-01T00:00:00.000Z");
    dbState.selectQueue.push(
      Array.from({ length: 11 }, (_, index) =>
        runRow(
          `r-${index}`,
          new Date(
            new Date("2026-12-02T00:00:00.000Z").getTime() + index * 1000,
          ),
        ),
      ),
    );
    dbState.selectQueue[1][0] = { ...runRow("r-oldest", oldest) };

    await runClassroomCode("u1", {
      codeId: "c1",
      language: "python",
      content: "print(1)",
    });

    expect(dbState.deletedWhere).not.toBeNull();
  });

  it("保留条数未超上限:不触发删除", async () => {
    dbState.selectQueue = [[codeRow()]];
    dbState.selectQueue.push(
      Array.from({ length: 5 }, (_, index) =>
        runRow(
          `r-${index}`,
          new Date(
            new Date("2026-12-02T00:00:00.000Z").getTime() + index * 1000,
          ),
        ),
      ),
    );

    await runClassroomCode("u1", {
      codeId: "c1",
      language: "python",
      content: "print(1)",
    });

    expect(dbState.deletedWhere).toBeNull();
  });
});
