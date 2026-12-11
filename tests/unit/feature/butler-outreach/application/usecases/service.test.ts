/**
 * 管家触达域写/读编排服务单测:桩接相邻层(queries、agent-internal-client、
 * agent-client、model-config/agent-publish 读路径),证触发编排全分支——
 * S-1 首次投递、S-3 周内限频、S-4 已创建吸收态、S-5 补投、E-* 异常保守
 * 分支——与未读判定/已读标记;周界以固定时钟锚(周一 00:00 Asia/Shanghai,
 * C-03)。端点直调与落库真值归接口轨真依赖直调。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { listAgentPublishStates } from "@/feature/agent-publish/application/usecases/queries";
import { getChatSessionModelConfig } from "@/feature/model-config/application/usecases/queries";
import type { ButlerOutreachRow } from "@/feature/butler-outreach/application/usecases/queries";
import {
  findButlerOutreach,
  saveButlerOutreachDelivery,
  saveButlerOutreachRead,
} from "@/feature/butler-outreach/application/usecases/queries";
import {
  getButlerOutreachUnread,
  markButlerOutreachRead,
  triggerButlerOutreach,
} from "@/feature/butler-outreach/application/usecases/service";
import {
  chatCreateSession,
  listSessionMessages,
  listSessions,
} from "@/share/ai/agent-client";
import {
  deliverButlerHint,
  fetchButlerState,
} from "@/share/ai/agent-internal-client";

vi.mock("@/feature/butler-outreach/application/usecases/queries", () => ({
  findButlerOutreach: vi.fn(),
  saveButlerOutreachDelivery: vi.fn(),
  saveButlerOutreachRead: vi.fn(),
}));
vi.mock("@/share/ai/agent-internal-client", () => ({
  fetchButlerState: vi.fn(),
  deliverButlerHint: vi.fn(),
}));
vi.mock("@/share/ai/agent-client", () => ({
  listSessions: vi.fn(),
  chatCreateSession: vi.fn(),
  listSessionMessages: vi.fn(),
}));
vi.mock("@/feature/model-config/application/usecases/queries", () => ({
  getChatSessionModelConfig: vi.fn(),
}));
vi.mock("@/feature/agent-publish/application/usecases/queries", () => ({
  listAgentPublishStates: vi.fn(),
}));
vi.mock("@/config/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

const findButlerOutreachMock = vi.mocked(findButlerOutreach);
const saveButlerOutreachDeliveryMock = vi.mocked(saveButlerOutreachDelivery);
const saveButlerOutreachReadMock = vi.mocked(saveButlerOutreachRead);
const fetchButlerStateMock = vi.mocked(fetchButlerState);
const deliverButlerHintMock = vi.mocked(deliverButlerHint);
const listSessionsMock = vi.mocked(listSessions);
const chatCreateSessionMock = vi.mocked(chatCreateSession);
const listSessionMessagesMock = vi.mocked(listSessionMessages);
const getChatSessionModelConfigMock = vi.mocked(getChatSessionModelConfig);
const listAgentPublishStatesMock = vi.mocked(listAgentPublishStates);

const USER_ID = "user-1";
const COOKIE = "session=abc";
const BUTLER_AGENT_ID = "butler-1";
const SESSION_ID = "sess-1";

// 固定时钟锚:2026-12-14 周一 10:00 Asia/Shanghai(=2026-12-13T16:00Z 起的自然周)
const NOW = new Date("2026-12-14T02:00:00Z");
// 本自然周内(周一 04:00 Shanghai)
const THIS_WEEK_DELIVERED = new Date("2026-12-13T20:00:00Z");
// 上自然周(周五)
const LAST_WEEK_DELIVERED = new Date("2026-12-10T00:00:00Z");

function outreachRow(
  overrides: Partial<ButlerOutreachRow> = {},
): ButlerOutreachRow {
  return {
    userId: USER_ID,
    lastDeliveredAt: null,
    lastReadAt: null,
    createdAt: LAST_WEEK_DELIVERED,
    updatedAt: LAST_WEEK_DELIVERED,
    ...overrides,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  findButlerOutreachMock.mockReset().mockResolvedValue(undefined);
  saveButlerOutreachDeliveryMock.mockReset().mockResolvedValue(undefined);
  saveButlerOutreachReadMock.mockReset().mockResolvedValue(undefined);
  fetchButlerStateMock
    .mockReset()
    .mockResolvedValue({ agentId: BUTLER_AGENT_ID, userHasAgent: false });
  deliverButlerHintMock.mockReset().mockResolvedValue(undefined);
  listSessionsMock
    .mockReset()
    .mockResolvedValue([
      { id: SESSION_ID, name: null, isRunning: false, updatedAt: "" },
    ]);
  chatCreateSessionMock.mockReset().mockResolvedValue({ id: SESSION_ID });
  listSessionMessagesMock.mockReset().mockResolvedValue([]);
  getChatSessionModelConfigMock.mockReset().mockResolvedValue({
    id: "cfg-1",
    name: "主力",
    providerType: "deepseek_credential",
    model: "deepseek-chat",
    credentialId: "cred-1",
    baseUrl: null,
    createdAt: "",
    updatedAt: "",
  });
  listAgentPublishStatesMock.mockReset().mockResolvedValue([]);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("triggerButlerOutreach 触发编排", () => {
  it("S-1 无记录且未创建伙伴 → 懒建(无会话走创建)并投递,写触达记录,返回 delivered", async () => {
    listSessionsMock.mockResolvedValue([]);

    const result = await triggerButlerOutreach(USER_ID, COOKIE);

    expect(result).toEqual({ action: "delivered" });
    expect(chatCreateSessionMock).toHaveBeenCalledWith(
      BUTLER_AGENT_ID,
      expect.objectContaining({ model: "deepseek-chat" }),
      COOKIE,
    );
    expect(deliverButlerHintMock).toHaveBeenCalledWith({
      userId: USER_ID,
      sessionId: SESSION_ID,
      agentId: BUTLER_AGENT_ID,
    });
    expect(saveButlerOutreachDeliveryMock).toHaveBeenCalledTimes(1);
  });

  it("S-1 已有会话不重复建,直接投递", async () => {
    const result = await triggerButlerOutreach(USER_ID, COOKIE);

    expect(result).toEqual({ action: "delivered" });
    expect(chatCreateSessionMock).not.toHaveBeenCalled();
    expect(deliverButlerHintMock).toHaveBeenCalledTimes(1);
  });

  it("S-4 已创建伙伴(判定查询属主名下有角色)→ 吸收态跳过,不投递不写记录", async () => {
    fetchButlerStateMock.mockResolvedValue({
      agentId: BUTLER_AGENT_ID,
      userHasAgent: true,
    });

    const result = await triggerButlerOutreach(USER_ID, COOKIE);

    expect(result).toEqual({ action: "skipped_completed" });
    expect(deliverButlerHintMock).not.toHaveBeenCalled();
    expect(saveButlerOutreachDeliveryMock).not.toHaveBeenCalled();
  });

  it("S-3 本周已投且投递后管家已开口 → 限频跳过,不投递", async () => {
    findButlerOutreachMock.mockResolvedValue(
      outreachRow({ lastDeliveredAt: THIS_WEEK_DELIVERED }),
    );
    listSessionMessagesMock.mockResolvedValue([
      {
        id: "m-1",
        role: "assistant",
        parts: [{ type: "text", text: "你好呀" }],
        createdAt: "2026-12-13T20:30:00.000Z",
      },
    ]);

    const result = await triggerButlerOutreach(USER_ID, COOKIE);

    expect(result).toEqual({ action: "skipped_rate_limited" });
    expect(deliverButlerHintMock).not.toHaveBeenCalled();
    expect(listSessionMessagesMock).toHaveBeenCalledWith(
      BUTLER_AGENT_ID,
      SESSION_ID,
      COOKIE,
      expect.anything(),
    );
  });

  it("S-5 本周已投但投递后管家未开口 → 补投一次并更新触达记录", async () => {
    findButlerOutreachMock.mockResolvedValue(
      outreachRow({ lastDeliveredAt: THIS_WEEK_DELIVERED }),
    );

    const result = await triggerButlerOutreach(USER_ID, COOKIE);

    expect(result).toEqual({ action: "redelivered" });
    expect(deliverButlerHintMock).toHaveBeenCalledTimes(1);
    expect(saveButlerOutreachDeliveryMock).toHaveBeenCalledTimes(1);
  });

  it("周界:上周已投(自然周滚动)视为本周未投,走首次投递", async () => {
    findButlerOutreachMock.mockResolvedValue(
      outreachRow({ lastDeliveredAt: LAST_WEEK_DELIVERED }),
    );

    const result = await triggerButlerOutreach(USER_ID, COOKIE);

    expect(result).toEqual({ action: "delivered" });
    expect(deliverButlerHintMock).toHaveBeenCalledTimes(1);
  });

  it("E-4 管家未发布 → 跳过且不投递", async () => {
    listAgentPublishStatesMock.mockResolvedValue([
      { agentId: BUTLER_AGENT_ID, published: false },
    ]);

    const result = await triggerButlerOutreach(USER_ID, COOKIE);

    expect(result).toEqual({ action: "skipped_unpublished" });
    expect(deliverButlerHintMock).not.toHaveBeenCalled();
  });

  it("E-3 判定查询(python 内网)失败 → 保守跳过并留痕,不投递", async () => {
    fetchButlerStateMock.mockRejectedValue(new Error("LOAD_FAILED"));

    const result = await triggerButlerOutreach(USER_ID, COOKIE);

    expect(result).toEqual({ action: "skipped_query_failed" });
    expect(deliverButlerHintMock).not.toHaveBeenCalled();
    expect(saveButlerOutreachDeliveryMock).not.toHaveBeenCalled();
  });

  it("E-2 管家未装配(定义缺位)→ failed,不投递", async () => {
    fetchButlerStateMock.mockResolvedValue({
      agentId: null,
      userHasAgent: false,
    });

    const result = await triggerButlerOutreach(USER_ID, COOKIE);

    expect(result).toEqual({ action: "failed" });
    expect(deliverButlerHintMock).not.toHaveBeenCalled();
  });

  it("E-2 懒建无模型绑定(管家未配模型)→ failed,不投递", async () => {
    listSessionsMock.mockResolvedValue([]);
    getChatSessionModelConfigMock.mockResolvedValue(null);

    const result = await triggerButlerOutreach(USER_ID, COOKIE);

    expect(result).toEqual({ action: "failed" });
    expect(chatCreateSessionMock).not.toHaveBeenCalled();
    expect(deliverButlerHintMock).not.toHaveBeenCalled();
  });

  it("E-1 投递失败 → failed,不写触达记录", async () => {
    deliverButlerHintMock.mockRejectedValue(new Error("LOAD_FAILED"));

    const result = await triggerButlerOutreach(USER_ID, COOKIE);

    expect(result).toEqual({ action: "failed" });
    expect(saveButlerOutreachDeliveryMock).not.toHaveBeenCalled();
  });
});

describe("getButlerOutreachUnread 未读判定", () => {
  it("无触达记录 → 无未读,agentId 仍随管家定位返回", async () => {
    const result = await getButlerOutreachUnread(USER_ID);

    expect(result).toEqual({ hasUnread: false, agentId: BUTLER_AGENT_ID });
  });

  it("已投递且从未读过 → 有未读", async () => {
    findButlerOutreachMock.mockResolvedValue(
      outreachRow({ lastDeliveredAt: THIS_WEEK_DELIVERED }),
    );

    const result = await getButlerOutreachUnread(USER_ID);

    expect(result).toEqual({ hasUnread: true, agentId: BUTLER_AGENT_ID });
  });

  it("已读时间不早于投递时间 → 无未读", async () => {
    findButlerOutreachMock.mockResolvedValue(
      outreachRow({
        lastDeliveredAt: THIS_WEEK_DELIVERED,
        lastReadAt: NOW,
      }),
    );

    const result = await getButlerOutreachUnread(USER_ID);

    expect(result).toEqual({ hasUnread: false, agentId: BUTLER_AGENT_ID });
  });

  it("从未投递 → 无未读", async () => {
    findButlerOutreachMock.mockResolvedValue(outreachRow());

    const result = await getButlerOutreachUnread(USER_ID);

    expect(result).toEqual({ hasUnread: false, agentId: BUTLER_AGENT_ID });
  });
});

describe("markButlerOutreachRead 已读标记", () => {
  it("标记即写 lastReadAt", async () => {
    await markButlerOutreachRead(USER_ID);

    expect(saveButlerOutreachReadMock).toHaveBeenCalledTimes(1);
    expect(saveButlerOutreachReadMock).toHaveBeenCalledWith(USER_ID);
  });
});
