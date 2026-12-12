/**
 * 课堂草稿端点壳测试:GET/PUT 经契约切面的调用形态(空入参 schema/写契约
 * 身份/body 解析失败落 null)与业务接线、响应透传;切面内核与会话行为归
 * 接口轨(classroom-draft.test.ts)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { GET, PUT } from "@/app/api/classroom/draft/route";
import { classroomDraftInputSchema } from "@/feature/classroom/validation";

const contract = vi.hoisted(() => ({
  withSessionApiContract: vi.fn(),
  respondWith: vi.fn((result: unknown) => result),
}));

const usecases = vi.hoisted(() => ({
  getClassroomDraft: vi.fn(),
  saveClassroomDraft: vi.fn(),
}));

vi.mock("@/app/api/contract", () => ({
  withSessionApiContract: contract.withSessionApiContract,
  respondWith: contract.respondWith,
}));

vi.mock("@/feature/classroom/application/usecases/queries", () => ({
  getClassroomDraft: usecases.getClassroomDraft,
}));

vi.mock("@/feature/classroom/application/usecases/service", () => ({
  saveClassroomDraft: usecases.saveClassroomDraft,
}));

const SENTINEL_RESULT = { ok: true as const, data: undefined };

beforeEach(() => {
  contract.withSessionApiContract
    .mockReset()
    .mockResolvedValue(SENTINEL_RESULT);
  contract.respondWith.mockClear();
});

describe("课堂草稿读端点 GET", () => {
  it("以空入参契约调用切面并接线草稿读用例", async () => {
    const request = new Request("http://localhost/api/classroom/draft");

    const result = await GET(request);

    expect(contract.withSessionApiContract).toHaveBeenCalledTimes(1);
    const [req, input, schema, operation] =
      contract.withSessionApiContract.mock.calls[0];
    expect(req).toBe(request);
    expect(input).toEqual({});
    expect(Object.keys((schema as { shape: object }).shape)).toEqual([]);
    operation("u1");
    expect(usecases.getClassroomDraft).toHaveBeenCalledWith("u1");
    expect(contract.respondWith).toHaveBeenCalledWith(SENTINEL_RESULT);
    expect(result).toBe(SENTINEL_RESULT);
  });
});

describe("课堂草稿写端点 PUT", () => {
  it("以草稿写契约(身份断言)调用切面并接线保存用例", async () => {
    const body = { content: "x=1", language: "python" };
    const request = new Request("http://localhost/api/classroom/draft", {
      method: "PUT",
      body: JSON.stringify(body),
    });

    await PUT(request);

    expect(contract.withSessionApiContract).toHaveBeenCalledTimes(1);
    const [req, input, schema, operation] =
      contract.withSessionApiContract.mock.calls[0];
    expect(req).toBe(request);
    expect(input).toEqual(body);
    expect(schema).toBe(classroomDraftInputSchema);
    operation("u1", body);
    expect(usecases.saveClassroomDraft).toHaveBeenCalledWith("u1", body);
  });

  it("请求体解析失败落 null 进契约(覆盖式保存无部分更新)", async () => {
    const request = new Request("http://localhost/api/classroom/draft", {
      method: "PUT",
      body: "not-json",
    });

    await PUT(request);

    expect(contract.withSessionApiContract.mock.calls[0][1]).toBeNull();
  });
});
