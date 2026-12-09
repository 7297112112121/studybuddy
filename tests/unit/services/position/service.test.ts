/**
 * 职位域写路径服务单测(src/services/position/service):桩接相邻层
 * (@/common/db、@/services/position/queries、@/common/logger),证唯一
 * 预检与落库载荷、命中检查与缺省合并、硬删编排与留痕;落库真值归接口轨
 * 真依赖直调。
 * 预期运行结果全红(服务体为骨架占位),等待实现落地。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/common/db";
import { API_ERROR } from "@/common/error";
import { logger } from "@/common/logger";
import { findPositionById, rowToView } from "@/services/position/queries";
import {
  createPosition,
  deletePosition,
  updatePosition,
} from "@/services/position/service";

vi.mock("@/common/db", () => ({
  db: {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    transaction: vi.fn(),
  },
}));
vi.mock("@/services/position/queries", () => ({
  findPositionById: vi.fn(),
  rowToView: vi.fn(),
}));
vi.mock("@/common/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

const selectMock = vi.mocked(db.select);
const insertMock = vi.mocked(db.insert);
const updateMock = vi.mocked(db.update);
const deleteMock = vi.mocked(db.delete);
const findPositionByIdMock = vi.mocked(findPositionById);
const rowToViewMock = vi.mocked(rowToView);
const infoMock = vi.mocked(logger.info);

beforeEach(() => {
  [selectMock, insertMock, updateMock, deleteMock].forEach((m) =>
    m.mockReset(),
  );
  findPositionByIdMock.mockReset();
  rowToViewMock.mockReset();
  infoMock.mockReset();
});

describe("createPosition 新增", () => {
  it("名称重复归一输入无效(INVALID_INPUT)且不落库", async () => {
    // TODO 断言预留:桩接 select 链回重复行后,断言 rejects.toMatchObject
    //   { code: API_ERROR.INVALID_INPUT } 且 insertMock 未被调
    await expect(
      createPosition({ name: "前端工程师", basePrompt: "提示词" }, "admin-1"),
    ).rejects.toThrow();
  });

  it("新名称落库载荷逐字对照并留痕", async () => {
    // TODO 断言预留:insert 载荷 { name: "前端工程师", basePrompt: "提示词" },
    //   rowToView 转发行投影,logger.info 携 { operatorId, positionId }
    await expect(
      createPosition({ name: "前端工程师", basePrompt: "提示词" }, "admin-1"),
    ).rejects.toThrow();
  });
});

describe("updatePosition 修改", () => {
  it("行未命中归一未找到(NOT_FOUND)", async () => {
    findPositionByIdMock.mockResolvedValue(undefined);

    await expect(
      updatePosition("pos-1", { name: "新名" }, "admin-1"),
    ).rejects.toMatchObject({ code: API_ERROR.NOT_FOUND });
  });

  it("改名撞他行归一输入无效(INVALID_INPUT)且不更新", async () => {
    // TODO 断言预留:findPositionById 回命中行,桩接 select 链回他行重复,
    //   断言 rejects INVALID_INPUT 且 updateMock 未被调
    await expect(
      updatePosition("pos-1", { name: "撞名" }, "admin-1"),
    ).rejects.toThrow();
  });

  it("改名排除自身通过且缺省合并(仅提交字段参与合并)", async () => {
    // TODO 断言预留:命中行 name 与入参同名(排除自身不触发预检),
    //   update 载荷 name 取新值、basePrompt 取旧行值,留痕携 positionId
    await expect(
      updatePosition("pos-1", { name: "同名" }, "admin-1"),
    ).rejects.toThrow();
  });
});

describe("deletePosition 删除", () => {
  it("行未命中归一未找到(NOT_FOUND)", async () => {
    findPositionByIdMock.mockResolvedValue(undefined);

    await expect(deletePosition("pos-404", "admin-1")).rejects.toMatchObject({
      code: API_ERROR.NOT_FOUND,
    });
  });

  it("命中行硬删并留痕(操作者、对象)", async () => {
    // TODO 断言预留:findPositionById 回命中行,delete 链 where id === "pos-1",
    //   logger.info 携 { operatorId, positionId, positionName }
    await expect(deletePosition("pos-1", "admin-1")).rejects.toThrow();
  });
});
