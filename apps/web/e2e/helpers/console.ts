/**
 * e2e 负断言守卫(纪律「断言与负空间」):生产构建对 dev-only 校验类缺陷
 * 天然失明,用例须断言无非预期 console error——监听导航前挂载、断言用例
 * 收尾。三类来源同口径:未捕获异常(pageerror)、console[type=error]、失败
 * 网络响应(status ≥ 400,文档级 500 与 XHR 降级同口径)。
 *
 * 白名单两层,唯一实现集中本文件:
 * - 全局层 GLOBAL_WHITELIST:跨用例既有噪音,条目四要素——来源匹配(URL/
 *   消息正则)、状态码、生效范围、理由;
 * - 用例层豁免:负例用例有意触发的 4xx/5xx,随断言显式传入并给理由。
 */
import { expect, type Page } from "@playwright/test";

/** 负断言来源三类。 */
export type IssueKind = "pageerror" | "console" | "network";

/** 单条监听所得问题。 */
type Issue = {
  kind: IssueKind;
  /** pageerror/console 为消息原文,network 为响应 URL。 */
  text: string;
  status?: number;
};

/** 白名单条目四要素;kind 缺省匹配全部来源。 */
export type WhitelistEntry = {
  kind?: IssueKind;
  /** 对 Issue.text 的匹配正则(URL 或消息原文)。 */
  source: RegExp;
  /** network 来源须同时匹配的状态码;其余来源不比对。 */
  status?: number;
  reason: string;
};

/** 全局层白名单:登记跨用例既有噪音。 */
const GLOBAL_WHITELIST: WhitelistEntry[] = [
  {
    source: /\/api\/chat\/agents/,
    status: 500,
    reason:
      "e2e 环境不运行 agent-service,ChatRail 装载失败分支由重试行承接,属预期降级",
  },
  {
    source: /\/api\/admin\/agents/,
    status: 500,
    reason:
      "e2e 环境不运行 agent-service,管理端 agent 清单装载失败分支承接,属预期降级",
  },
  {
    source: /\/api\/chat\/agents/,
    status: 401,
    reason:
      "退出登录后旧页 ChatRail 重取,未登录 401 属登录态切换既有噪音,UI 由会话守卫承接",
  },
  {
    source: /\/api\/chat\/previews/,
    status: 401,
    reason:
      "退出登录后旧页 ChatRail 重取,未登录 401 属登录态切换既有噪音(与 /api/chat/agents 同口径)",
  },
  {
    source: /\/api\/workbench\/layout/,
    status: 401,
    reason:
      "退出登录跳转竞态经 /login 回工作台挂载瞬间布局重取,未登录 401 属登录态切换既有噪音,UI 由会话守卫承接(与 /api/chat/agents 同口径)",
  },
];

/** 条目是否命中(issue 与白名单匹配)。 */
function isWhitelisted(issue: Issue, entries: WhitelistEntry[]): boolean {
  return entries.some((entry) => {
    if (entry.kind !== undefined && entry.kind !== issue.kind) return false;
    if (!entry.source.test(issue.text)) return false;
    if (issue.kind === "network" && entry.status !== undefined) {
      return entry.status === issue.status;
    }
    return true;
  });
}

/**
 * 导航前挂载三类监听;收尾调用 expectClean 断言无非预期错误。
 * extraAllow 为用例层豁免(负例有意触发,须给理由)。
 */
export function attachIssueCollector(page: Page) {
  const issues: Issue[] = [];

  page.on("pageerror", (error) => {
    issues.push({ kind: "pageerror", text: error.message });
  });
  page.on("console", (message) => {
    if (message.type() === "error") {
      // 资源加载类错误文本不含 URL,附带来源定位供白名单匹配
      const url = message.location()?.url ?? "";
      issues.push({ kind: "console", text: `${message.text()} ${url}` });
    }
  });
  page.on("response", (response) => {
    if (response.status() >= 400) {
      issues.push({
        kind: "network",
        text: response.url(),
        status: response.status(),
      });
    }
  });

  return {
    expectClean(extraAllow?: WhitelistEntry[]) {
      const unexpected = issues.filter(
        (issue) =>
          !isWhitelisted(issue, [...GLOBAL_WHITELIST, ...(extraAllow ?? [])]),
      );
      expect(
        unexpected.map((issue) =>
          `${issue.kind} ${issue.status ?? ""} ${issue.text}`.trim(),
        ),
        "出现非预期错误(pageerror/console error/失败网络响应)",
      ).toEqual([]);
    },
  };
}
