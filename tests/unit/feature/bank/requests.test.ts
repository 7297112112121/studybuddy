/**
 * 题库域统一接口客户端端点词汇测试(src/feature/bank/requests.ts):
 * fetch 全桩断言读端点接线与写端点请求组装(方法、URL、查询串转义);
 * 契约结果解析语义归契约切面测试,此处只证端点词汇与请求组装单一来源。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  fetchBankQuestions,
  fetchBankTree,
  deleteBankQuestion,
} from "@/feature/bank/requests";
import { API_ROUTES, apiBankQuestion } from "@/config/routes";

function stubContractFetch(): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async (): Promise<Response> => {
    return new Response(
      JSON.stringify({ ok: false, error: "INTERNAL_ERROR" }),
      {
        status: 500,
        headers: { "content-type": "application/json" },
      },
    );
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

/** 取首个 fetch 调用的 [url, init] 对。 */
function firstCall(fetchMock: ReturnType<typeof vi.fn>): [string, RequestInit] {
  return fetchMock.mock.calls[0] as [string, RequestInit];
}

describe("bank 读端点接线", () => {
  it("分组索引:GET 指向端点词汇 URL", async () => {
    const fetchMock = stubContractFetch();

    await fetchBankTree();

    const [fetchedUrl, init] = firstCall(fetchMock);
    expect(fetchedUrl).toBe(API_ROUTES.bankTree);
    expect(init.method).toBeUndefined(); // 缺省 GET 由契约层补齐
    expect(init.body).toBeUndefined();
  });

  it("章节题目:GET 携带科目/章节查询串且特殊字符经 URI 转义", async () => {
    const fetchMock = stubContractFetch();

    await fetchBankQuestions("计算机网络", "第三章/上");

    const [fetchedUrl] = firstCall(fetchMock);
    expect(fetchedUrl).toBe(
      `${API_ROUTES.bankQuestions}?subject=${encodeURIComponent("计算机网络")}&chapter=${encodeURIComponent("第三章/上")}`,
    );
  });
});

describe("bank 写端点请求组装", () => {
  it("清除单题:DELETE 指向单题端点词汇 URL", async () => {
    const fetchMock = stubContractFetch();

    await deleteBankQuestion("q-1");

    const [fetchedUrl, init] = firstCall(fetchMock);
    expect(fetchedUrl).toBe(apiBankQuestion("q-1"));
    expect(init.method).toBe("DELETE");
  });
});
