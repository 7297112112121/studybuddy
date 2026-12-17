/**
 * /api/admin/background-config 真依赖接口测试:直接调用 route handler,
 * 真实 Postgres;仅 getCurrentSession 桩接(请求上下文)。期望以裸读
 * site_background_config 表为准,不由被测服务层推导(接口测试纪律:
 * 真依赖、期望值独立)。场景编号对照【场景表确认】S1/S5/S6/S7。
 * 业务编排在设计期为壳,编排与落库用例预期红(实现缺失型),实现落地
 * 后转绿;权限与复验归门控文件(admin-background-config)。
 */
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

import { GET, PUT } from "@/app/api/admin/background-config/route";
import { db } from "@/config/db";
import { API_ROUTES } from "@/config/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { ADMIN_ROLE } from "@/feature/auth/validation";
import { siteBackgroundConfig } from "@/db/schema";
import type { SiteBackgroundConfigView } from "@/feature/site-background/validation";

const ORIGIN = "http://localhost";

beforeEach(async () => {
  const session: AuthSession = {
    user: {
      id: "admin-1",
      name: "管理员",
      username: "admin",
      role: ADMIN_ROLE,
    },
    session: { id: "s1", userId: "admin-1", expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
  await db.delete(siteBackgroundConfig);
});

afterAll(async () => {
  await db.$client.end();
});

function getRequest(): Request {
  return new Request(`${ORIGIN}${API_ROUTES.adminBackgroundConfig}`);
}

function putRequest(body: SiteBackgroundConfigView): Request {
  return new Request(`${ORIGIN}${API_ROUTES.adminBackgroundConfig}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** 裸读表单行(期望值独立:直查库,不走被测链路)。 */
async function readTableRow() {
  const rows = await db.select().from(siteBackgroundConfig);
  return rows;
}

describe("站点背景配置读链(S7 回退)", () => {
  it("表空时 GET 回出厂回退视图:星点候选加动画关", async () => {
    const response = await GET(getRequest());
    const body = await response.json();
    expect(body).toEqual({
      ok: true,
      data: { candidate: "stars", animationEnabled: false },
    });
  });
});

describe("站点背景配置写链(S1 主线)", () => {
  it("PUT 合法输入落库单行并回更新后视图,裸读表值一致", async () => {
    const input: SiteBackgroundConfigView = {
      candidate: "aurora",
      animationEnabled: true,
    };
    const response = await PUT(putRequest(input));
    const body = await response.json();
    expect(body).toEqual({ ok: true, data: input });
    const rows = await readTableRow();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.candidate).toBe("aurora");
    expect(rows[0]?.animationEnabled).toBe(true);
  });

  it("PUT 后 GET 回读与写入值一致", async () => {
    const input: SiteBackgroundConfigView = {
      candidate: "stars",
      animationEnabled: true,
    };
    await PUT(putRequest(input));
    const response = await GET(getRequest());
    const body = await response.json();
    expect(body).toEqual({ ok: true, data: input });
  });

  it("表空首次 PUT 创建单行(S7)", async () => {
    const input: SiteBackgroundConfigView = {
      candidate: "aurora",
      animationEnabled: false,
    };
    await PUT(putRequest(input));
    const rows = await readTableRow();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.candidate).toBe("aurora");
  });

  it("同值重复 PUT 收敛为单行覆盖(S6)", async () => {
    const input: SiteBackgroundConfigView = {
      candidate: "stars",
      animationEnabled: false,
    };
    await PUT(putRequest(input));
    await PUT(putRequest(input));
    const rows = await readTableRow();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.candidate).toBe("stars");
    expect(rows[0]?.animationEnabled).toBe(false);
  });

  it("并发 PUT 不同值收敛单行,终值属提交集合(S5)", async () => {
    const inputs: SiteBackgroundConfigView[] = [
      { candidate: "stars", animationEnabled: true },
      { candidate: "aurora", animationEnabled: false },
    ];
    await Promise.all(inputs.map((input) => PUT(putRequest(input))));
    const rows = await readTableRow();
    expect(rows).toHaveLength(1);
    expect(
      inputs.some(
        (input) =>
          input.candidate === rows[0]?.candidate &&
          input.animationEnabled === rows[0]?.animationEnabled,
      ),
    ).toBe(true);
  });
});
