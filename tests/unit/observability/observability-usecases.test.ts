/**
 * 观测域读写 usecase 单元测试:桩接 @/config/db 与 logger,证幂等写入、
 * 会话形成/冲突回退、序号递增、最近时间更新、30 天清理与查询映射分支。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  transactionMock,
  selectMock,
  insertMock,
  updateMock,
  deleteMock,
  loggerErrorMock,
} = vi.hoisted(() => ({
  transactionMock: vi.fn(),
  selectMock: vi.fn(),
  insertMock: vi.fn(),
  updateMock: vi.fn(),
  deleteMock: vi.fn(),
  loggerErrorMock: vi.fn(),
}));

vi.mock("@/config/db", () => ({
  db: {
    transaction: transactionMock,
    select: selectMock,
    insert: insertMock,
    update: updateMock,
    delete: deleteMock,
  },
}));
vi.mock("@/config/logger", () => ({
  logger: { error: loggerErrorMock, info: vi.fn(), warn: vi.fn() },
}));

import { API_ERROR, ApiError } from "@/config/error";
import {
  cleanupExpiredObservability,
  recordModelCall,
} from "@/feature/observability/application/usecases/service";
import {
  getObservabilitySessionCalls,
  listObservabilitySessions,
} from "@/feature/observability/application/usecases/queries";
import type {
  ModelCallSnapshot,
  ObservabilitySessionView,
} from "@/feature/observability/validation";

type SelectStep = {
  rows?: unknown[];
  limitRows?: unknown[];
};

let selectSteps: SelectStep[] = [];
let insertSteps: Array<{ returning: unknown[] }> = [];
let deleteSteps: Array<unknown[] | undefined> = [];
const updateSetCalls: unknown[] = [];

function snapshotOf(
  overrides: Partial<ModelCallSnapshot> = {},
): ModelCallSnapshot {
  return {
    callId: "call-1",
    source: "chat",
    sessionKey: "session-1",
    userId: "user-1",
    agentId: "agent-1",
    model: "deepseek-chat",
    startedAt: "2026-12-22T10:00:00.000Z",
    completedAt: "2026-12-22T10:00:03.000Z",
    status: "complete",
    missingParts: [],
    input: { messages: [], toolDefinitions: [] },
    output: { blocks: [], finishReason: "completed" },
    ...overrides,
  };
}

function buildSelectMock(): void {
  selectMock.mockImplementation(() => {
    const step = selectSteps.shift() ?? {};
    const rows = step.rows ?? [];
    const limit = vi.fn(() => Promise.resolve(step.limitRows ?? rows));
    const where = vi.fn(() =>
      Object.assign(Promise.resolve(rows), {
        limit,
        orderBy: vi.fn(() => Promise.resolve(rows)),
      }),
    );
    const orderBy = vi.fn(() => Promise.resolve(rows));
    const leftJoin = vi.fn(() => ({ orderBy, where }));
    return { from: vi.fn(() => ({ where, leftJoin })) };
  });
}

function buildInsertMock(): void {
  insertMock.mockImplementation(() => {
    const step = insertSteps.shift() ?? { returning: [] };
    return {
      values: vi.fn(() => ({
        onConflictDoNothing: vi.fn(() => ({
          returning: vi.fn(() => Promise.resolve(step.returning)),
        })),
      })),
    };
  });
}

function buildUpdateMock(): void {
  updateMock.mockImplementation(() => ({
    set: vi.fn((values: unknown) => {
      updateSetCalls.push(values);
      return { where: vi.fn(() => Promise.resolve(undefined)) };
    }),
  }));
}

function buildDeleteMock(): void {
  deleteMock.mockImplementation(() => {
    const rows = deleteSteps.shift();
    return {
      where: vi.fn(() => ({
        returning: vi.fn(() => Promise.resolve(rows ?? [])),
        then: (resolve: (value: undefined) => void) =>
          Promise.resolve(undefined).then(resolve),
      })),
    };
  });
}

const tx = {
  select: selectMock,
  insert: insertMock,
  update: updateMock,
  delete: deleteMock,
};

beforeEach(() => {
  selectSteps = [];
  insertSteps = [];
  deleteSteps = [];
  updateSetCalls.length = 0;
  [transactionMock, selectMock, insertMock, updateMock, deleteMock].forEach(
    (mock) => mock.mockReset(),
  );
  loggerErrorMock.mockReset();
  buildSelectMock();
  buildInsertMock();
  buildUpdateMock();
  buildDeleteMock();
  transactionMock.mockImplementation(
    async (callback: (tx: unknown) => unknown) => callback(tx),
  );
});

describe("recordModelCall", () => {
  it("同一调用标识已存在时直接返回且不创建会话或记录", async () => {
    selectSteps = [{ limitRows: [{ id: "existing-call" }] }];

    await recordModelCall(snapshotOf({ completedAt: null }));

    expect(selectMock).toHaveBeenCalledTimes(1);
    expect(insertMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("首次调用创建观测会话与记录并回写最近时间", async () => {
    selectSteps = [
      { limitRows: [] },
      { limitRows: [] },
      { rows: [{ maxSequence: null }] },
    ];
    insertSteps = [
      {
        returning: [
          {
            id: "session-1",
            lastCallAt: new Date("2026-12-22T10:00:00.000Z"),
          },
        ],
      },
      { returning: [{ id: "call-row-1" }] },
    ];

    await recordModelCall(snapshotOf());

    expect(insertMock).toHaveBeenCalledTimes(2);
    expect(updateSetCalls).toEqual([
      { lastCallAt: new Date("2026-12-22T10:00:00.000Z") },
    ]);
  });

  it("已存在会话且调用写入冲突时跳过最近时间更新", async () => {
    selectSteps = [
      { limitRows: [] },
      {
        limitRows: [
          { id: "session-1", lastCallAt: new Date("2027-01-01T00:00:00.000Z") },
        ],
      },
      { rows: [{ maxSequence: 2 }] },
    ];
    insertSteps = [{ returning: [] }];

    await recordModelCall(snapshotOf());

    expect(insertMock).toHaveBeenCalledTimes(1);
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("会话创建冲突时回读现有会话并按较晚时间更新", async () => {
    selectSteps = [
      { limitRows: [] },
      { limitRows: [] },
      {
        limitRows: [
          {
            id: "session-conflict",
            lastCallAt: new Date("2026-12-20T00:00:00.000Z"),
          },
        ],
      },
      { rows: [{ maxSequence: 1 }] },
    ];
    insertSteps = [{ returning: [] }, { returning: [{ id: "call-row-2" }] }];

    await recordModelCall(snapshotOf());

    expect(updateSetCalls).toEqual([
      { lastCallAt: new Date("2026-12-22T10:00:00.000Z") },
    ]);
  });

  it("会话创建与会话回读均未命中时抛出观测会话形成失败", async () => {
    selectSteps = [{ limitRows: [] }, { limitRows: [] }, { limitRows: [] }];
    insertSteps = [{ returning: [] }];

    await expect(recordModelCall(snapshotOf())).rejects.toThrow(
      "观测会话形成失败",
    );
  });
});

describe("cleanupExpiredObservability", () => {
  it("删除过期调用与会话并返回删除条数", async () => {
    deleteSteps = [[{ id: "old-1" }, { id: "old-2" }], undefined];

    const removed = await cleanupExpiredObservability(
      new Date("2026-12-22T12:00:00.000Z"),
    );

    expect(removed).toBe(2);
    expect(deleteMock).toHaveBeenCalledTimes(2);
  });

  it("未传时间时使用当前时间执行清理", async () => {
    deleteSteps = [[], undefined];

    await expect(cleanupExpiredObservability()).resolves.toBe(0);
  });
});

describe("观测只读查询", () => {
  it("会话列表映射用户名缺失与存在两种情况", async () => {
    selectSteps = [
      {
        rows: [
          {
            id: "session-1",
            source: "chat",
            userId: "user-1",
            userName: "小明",
            agentId: "agent-1",
            lastCallAt: new Date("2026-12-22T10:00:03.000Z"),
          },
          {
            id: "session-2",
            source: "memory",
            userId: "user-2",
            userName: null,
            agentId: null,
            lastCallAt: new Date("2026-12-22T09:00:00.000Z"),
          },
        ],
      },
    ];

    const sessions: ObservabilitySessionView[] =
      await listObservabilitySessions();

    expect(sessions).toEqual([
      {
        id: "session-1",
        source: "chat",
        userId: "user-1",
        userName: "小明",
        agentId: "agent-1",
        lastCallAt: "2026-12-22T10:00:03.000Z",
      },
      {
        id: "session-2",
        source: "memory",
        userId: "user-2",
        userName: null,
        agentId: null,
        lastCallAt: "2026-12-22T09:00:00.000Z",
      },
    ]);
  });

  it("会话不存在时归一未找到", async () => {
    selectSteps = [{ limitRows: [] }];

    await expect(
      getObservabilitySessionCalls("missing-session"),
    ).rejects.toMatchObject({ code: API_ERROR.NOT_FOUND });
    await expect(
      getObservabilitySessionCalls("missing-session"),
    ).rejects.toBeInstanceOf(ApiError);
  });

  it("会话调用记录映射完成时间存在与缺失并保持空输入输出", async () => {
    selectSteps = [
      {
        limitRows: [
          {
            id: "session-1",
            source: "chat",
            userId: "user-1",
            userName: "小明",
            agentId: "agent-1",
            lastCallAt: new Date("2026-12-22T10:00:03.000Z"),
          },
        ],
      },
      {
        rows: [
          {
            id: "row-1",
            callId: "call-1",
            sequence: 1,
            model: "deepseek-chat",
            status: "complete",
            missingParts: [],
            startedAt: new Date("2026-12-22T10:00:00.000Z"),
            completedAt: new Date("2026-12-22T10:00:03.000Z"),
            input: { messages: [], toolDefinitions: [] },
            output: { blocks: [], finishReason: "completed" },
          },
          {
            id: "row-2",
            callId: "call-2",
            sequence: 2,
            model: "deepseek-chat",
            status: "incomplete",
            missingParts: ["output", "finishReason"],
            startedAt: new Date("2026-12-22T10:00:05.000Z"),
            completedAt: null,
            input: null,
            output: null,
          },
        ],
      },
    ];

    const view = await getObservabilitySessionCalls("session-1");

    expect(view.calls).toHaveLength(2);
    expect(view.calls[1]).toMatchObject({
      completedAt: null,
      input: null,
      output: null,
      sequence: 2,
    });
  });
});
