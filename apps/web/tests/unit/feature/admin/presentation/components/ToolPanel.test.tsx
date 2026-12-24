/**
 * ToolPanel 面板测试(纯 props 驱动):清单分类/启用徽标、内部工具只读
 * 详情与启停、mcp 编辑表单与 transport 切换、新建占位提示、禁用确认弹窗
 * 名单与确认/取消回调、空态与装载失败;store 编排归 stores 测试轨。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import ToolPanel from "@/feature/admin/presentation/components/ToolPanel";
import type { ToolDraft } from "@/feature/tool/domain/tool-draft";
import { toolDraftFromView } from "@/feature/tool/domain/tool-draft";
import type { AdminToolView } from "@/feature/tool/validation";
import adminMessages from "@/share/locales/zh-CN/admin.json";

afterEach(cleanup);

const INTERNAL_TOOL: AdminToolView = {
  id: "tool-1",
  category: "internal",
  key: "calendar_query",
  name: "日历查询",
  description: "查询用户日历空闲时段",
  enabled: true,
  toolGroupKey: "calendar_crud",
  isTeamDeveloped: true,
  connectionConfig: null,
  hasCredential: false,
  createdAt: "2026-12-08T10:00:00",
  updatedAt: "2026-12-08T10:00:00",
};

const MCP_TOOL: AdminToolView = {
  id: "tool-2",
  category: "mcp",
  key: null,
  name: "代码运行器",
  description: "stdio 形态 mcp 工具",
  enabled: false,
  toolGroupKey: null,
  isTeamDeveloped: false,
  connectionConfig: {
    transport: "stdio",
    command: "docker",
    args: ["run", "srv"],
  },
  hasCredential: false,
  createdAt: "2026-12-08T10:00:00",
  updatedAt: "2026-12-08T10:00:00",
};

const MCP_DRAFT: ToolDraft = toolDraftFromView(MCP_TOOL);

type PanelProps = Parameters<typeof ToolPanel>[0];

function baseProps(overrides: Partial<PanelProps> = {}): PanelProps {
  return {
    tools: [INTERNAL_TOOL, MCP_TOOL],
    selectedId: "tool-2",
    draft: MCP_DRAFT,
    fieldErrors: new Set<string>(),
    saveError: false,
    loadError: false,
    toggling: false,
    kickAgents: null,
    kickLoading: false,
    onSelect: vi.fn(),
    onCreate: vi.fn(),
    onDraftChange: vi.fn(),
    onSave: vi.fn(),
    onDiscard: vi.fn(),
    onToggle: vi.fn(),
    onConfirmKick: vi.fn(),
    onCancelKick: vi.fn(),
    onRetry: vi.fn(),
    ...overrides,
  };
}

function renderPanel(props: PanelProps) {
  return render(
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      <ToolPanel {...props} />
    </NextIntlClientProvider>,
  );
}

describe("ToolPanel 清单区", () => {
  it("清单项呈现名称、分类徽标与启用状态徽标", () => {
    renderPanel(baseProps());
    // 徽标断言收窄到清单区:详情区开关标签会复用「已启用/未启用」文案
    const list = within(screen.getByTestId("tool-list"));

    expect(list.getByText("日历查询")).toBeDefined();
    expect(list.getByText("代码运行器")).toBeDefined();
    expect(list.getByText("内部")).toBeDefined();
    expect(list.getByText("MCP")).toBeDefined();
    expect(list.getByText("已启用")).toBeDefined();
    expect(list.getByText("未启用")).toBeDefined();
  });

  it("清单装载失败呈现错误条,点击重试触发 onRetry", () => {
    const onRetry = vi.fn();
    renderPanel(
      baseProps({
        loadError: true,
        tools: [],
        selectedId: null,
        draft: null,
        onRetry,
      }),
    );

    expect(screen.getByText("工具清单加载失败")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "重试" }));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("空清单呈现空态文案", () => {
    renderPanel(
      baseProps({
        tools: [],
        selectedId: null,
        draft: null,
        loadError: false,
      }),
    );

    expect(screen.getByText("暂无工具")).toBeDefined();
  });
});

describe("ToolPanel 内部工具详情", () => {
  it("内部工具只读详情:名称/key/只读提示在场,不渲染编辑输入", () => {
    renderPanel(
      baseProps({
        selectedId: "tool-1",
        draft: toolDraftFromView(INTERNAL_TOOL),
      }),
    );

    expect(screen.getByText("calendar_query")).toBeDefined();
    expect(
      screen.getByText("系统内部工具仅可启用/禁用,不可编辑"),
    ).toBeDefined();
    expect(screen.queryByLabelText("名称")).toBeNull();
  });

  it("内部工具启停开关切换触发 onToggle(携带工具视图与目标状态)", () => {
    const onToggle = vi.fn();
    renderPanel(
      baseProps({
        selectedId: "tool-1",
        draft: toolDraftFromView(INTERNAL_TOOL),
        onToggle,
      }),
    );

    fireEvent.click(screen.getByRole("switch", { name: "已启用" }));

    expect(onToggle).toHaveBeenCalledWith(INTERNAL_TOOL, false);
  });
});

describe("ToolPanel mcp 工具表单", () => {
  it("stdio 工具详情呈现启动命令字段,HTTP 专属字段不在场", () => {
    renderPanel(baseProps());

    expect(screen.getByLabelText("启动命令")).toBeDefined();
    expect(screen.queryByLabelText("服务地址")).toBeNull();
  });

  it("transport 切换经整对象上抛 HTTP 判别值,由受控草稿驱动换组", () => {
    const onDraftChange = vi.fn();
    renderPanel(baseProps({ onDraftChange }));

    fireEvent.change(screen.getByLabelText("传输方式"), {
      target: { value: "streamable_http" },
    });

    expect(onDraftChange).toHaveBeenCalledWith(
      expect.objectContaining({ transport: "streamable_http" }),
    );
  });

  it("HTTP 工具草稿呈现服务地址与请求头字段,stdio 专属字段不在场", () => {
    renderPanel(
      baseProps({
        draft: {
          ...MCP_DRAFT,
          transport: "streamable_http",
          url: "http://127.0.0.1:8080/mcp",
        },
      }),
    );

    expect(screen.getByLabelText("服务地址")).toBeDefined();
    expect(screen.getByLabelText("请求头(JSON)")).toBeDefined();
    expect(screen.queryByLabelText("启动命令")).toBeNull();
  });

  it("字段校验错误就地呈现:name 与 url 字段错误文案", () => {
    renderPanel(
      baseProps({
        fieldErrors: new Set(["name", "url"]),
        draft: { ...MCP_DRAFT, transport: "streamable_http" },
      }),
    );

    expect(screen.getByText("请填写工具名称")).toBeDefined();
    expect(screen.getByText("请填写服务地址")).toBeDefined();
  });

  it("新建占位呈现默认禁用提示,不渲染启停开关", () => {
    renderPanel(
      baseProps({
        selectedId: "tool-local-1",
        draft: toolDraftFromView(MCP_TOOL),
      }),
    );

    expect(
      screen.getByText("新工具创建后默认禁用,启用后方可配置到 Agent"),
    ).toBeDefined();
    // 团队标记开关在场;启停开关(已启用/未启用标签)不渲染
    expect(screen.getByRole("switch", { name: "本团队开发" })).toBeDefined();
    expect(screen.queryByRole("switch", { name: "已启用" })).toBeNull();
    expect(screen.queryByRole("switch", { name: "未启用" })).toBeNull();
  });

  it("保存失败呈现失败条", () => {
    renderPanel(baseProps({ saveError: true }));

    expect(screen.getByText("保存失败,请稍后重试")).toBeDefined();
  });
});

describe("ToolPanel 禁用确认弹窗", () => {
  it("kickAgents 非 null 时弹窗开,受影响 agent 名单逐行呈现", () => {
    renderPanel(
      baseProps({
        kickAgents: [
          { agentId: "agt-1", agentName: "示例 agent 甲" },
          { agentId: "agt-2", agentName: "示例 agent 乙" },
        ],
      }),
    );

    expect(screen.getByText("确认禁用并踢出该工具?")).toBeDefined();
    expect(screen.getByText("示例 agent 甲")).toBeDefined();
    expect(screen.getByText("示例 agent 乙")).toBeDefined();
    expect(
      screen.getByText(/重新启用不会自动复原,需逐个 Agent 重新配置/),
    ).toBeDefined();
  });

  it("确认踢出触发 onConfirmKick", () => {
    const onConfirmKick = vi.fn();
    renderPanel(
      baseProps({
        kickAgents: [{ agentId: "agt-1", agentName: "示例 agent 甲" }],
        onConfirmKick,
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: "确认踢出" }));

    expect(onConfirmKick).toHaveBeenCalledTimes(1);
  });

  it("取消弹窗触发 onCancelKick", () => {
    const onCancelKick = vi.fn();
    renderPanel(
      baseProps({
        kickAgents: [{ agentId: "agt-1", agentName: "示例 agent 甲" }],
        onCancelKick,
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: "取消" }));

    expect(onCancelKick).toHaveBeenCalledTimes(1);
  });

  it("名单反查在途呈现查询中文案,确认钮禁用防双发", () => {
    renderPanel(
      baseProps({
        kickAgents: [],
        kickLoading: true,
      }),
    );

    expect(screen.getByText("正在查询受影响 Agent…")).toBeDefined();
    expect(
      (screen.getByRole("button", { name: "确认踢出" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });
});

describe("ToolPanel 清单区样式与交互", () => {
  /** 清单区内取工具行按钮元素(按工具名反查最近 button 祖先)。 */
  function listItem(listName: string) {
    const list = within(screen.getByTestId("tool-list"));
    return list.getByText(listName).closest("button") as HTMLElement;
  }

  it("选中清单项描边主色带底色,未选中项描边透明", () => {
    renderPanel(baseProps());

    expect(listItem("代码运行器").className).toContain("border-primary");
    expect(listItem("代码运行器").className).toContain("bg-accent");
    expect(listItem("日历查询").className).toContain("border-transparent");
    expect(listItem("日历查询").className).toContain("border-l-2");
  });

  it("清单项点击触发 onSelect(携带工具 id)", () => {
    const onSelect = vi.fn();
    renderPanel(baseProps({ onSelect }));

    fireEvent.click(listItem("日历查询"));

    expect(onSelect).toHaveBeenCalledWith("tool-1");
  });

  it("内部工具徽标灰调、MCP 工具徽标主色调,启用/未启用状态点色区分", () => {
    renderPanel(baseProps());

    const internalBadge = within(listItem("日历查询")).getByText("内部");
    expect(internalBadge.className).toContain("text-[10px]");
    expect(internalBadge.className).toContain("bg-muted");
    const mcpBadge = within(listItem("代码运行器")).getByText("MCP");
    expect(mcpBadge.className).toContain("bg-primary/10");

    const internalDot = listItem("日历查询").querySelector(
      "span[aria-hidden='true']",
    );
    expect(internalDot?.className).toContain("bg-emerald-500");
    const mcpDot = listItem("代码运行器").querySelector(
      "span[aria-hidden='true']",
    );
    expect(mcpDot?.className).toContain("bg-muted-foreground/40");
  });

  it("新建入口按钮呈现默认文案", () => {
    renderPanel(baseProps());

    expect(screen.getByRole("button", { name: "新建 MCP 工具" })).toBeDefined();
  });
});

describe("ToolPanel 详情占位与新建判定", () => {
  it("无选中无草稿:详情区呈现占位引导文案", () => {
    renderPanel(baseProps({ tools: [], selectedId: null, draft: null }));

    expect(screen.getByText("从左侧选择一个工具,或新建一个")).toBeDefined();
  });

  it("selectedId 为空但草稿在场:不提示新建默认禁用,启停区不渲染", () => {
    renderPanel(baseProps({ tools: [], selectedId: null }));

    expect(
      screen.queryByText("新工具创建后默认禁用,启用后方可配置到 Agent"),
    ).toBeNull();
    expect(screen.queryByRole("switch", { name: "已启用" })).toBeNull();
    expect(screen.queryByRole("switch", { name: "未启用" })).toBeNull();
  });

  it("编辑既有工具:不提示新建默认禁用", () => {
    renderPanel(baseProps());

    expect(
      screen.queryByText("新工具创建后默认禁用,启用后方可配置到 Agent"),
    ).toBeNull();
  });
});

describe("ToolPanel 内部工具详情字段", () => {
  it("内部工具详情呈现名称/标识/描述标签与只读描述正文", () => {
    renderPanel(
      baseProps({
        selectedId: "tool-1",
        draft: toolDraftFromView(INTERNAL_TOOL),
      }),
    );

    expect(screen.getByText("名称")).toBeDefined();
    expect(screen.getByText("工具标识(key)")).toBeDefined();
    expect(screen.getByText("描述")).toBeDefined();
    expect(screen.getByText("查询用户日历空闲时段")).toBeDefined();
  });

  it("内部工具 key 为空:标识区不渲染", () => {
    renderPanel(
      baseProps({
        selectedId: "tool-1",
        draft: toolDraftFromView(INTERNAL_TOOL),
        tools: [{ ...INTERNAL_TOOL, key: null }],
      }),
    );

    expect(screen.queryByText("工具标识(key)")).toBeNull();
  });

  it("内部工具描述为空:描述区不渲染", () => {
    renderPanel(
      baseProps({
        selectedId: "tool-1",
        draft: toolDraftFromView(INTERNAL_TOOL),
        tools: [{ ...INTERNAL_TOOL, description: "" }],
      }),
    );

    expect(screen.queryByText("描述")).toBeNull();
  });
});

describe("ToolPanel mcp 表单字段", () => {
  it("表单字段标签经 label 关联:名称/描述/启动参数/环境变量在场", () => {
    renderPanel(baseProps());

    expect(screen.getByLabelText("名称")).toBeDefined();
    expect(screen.getByLabelText("描述")).toBeDefined();
    expect(screen.getByLabelText("启动参数(JSON 数组)")).toBeDefined();
    expect(screen.getByLabelText("环境变量(JSON)")).toBeDefined();
  });

  it("传输方式下拉呈现两种传输选项文案", () => {
    renderPanel(baseProps());

    expect(
      screen.getByRole("option", { name: "HTTP(streamable)" }),
    ).toBeDefined();
    expect(screen.getByRole("option", { name: "stdio 子进程" })).toBeDefined();
  });

  it.each([
    { label: "名称", key: "name", value: "新名", transport: "stdio" },
    { label: "描述", key: "description", value: "新描述", transport: "stdio" },
    { label: "启动命令", key: "command", value: "python", transport: "stdio" },
    {
      label: "启动参数(JSON 数组)",
      key: "argsText",
      value: '["-v"]',
      transport: "stdio",
    },
    {
      label: "环境变量(JSON)",
      key: "envText",
      value: '{"K":"V"}',
      transport: "stdio",
    },
    {
      label: "服务地址",
      key: "url",
      value: "http://127.0.0.1:9000/mcp",
      transport: "http",
    },
    {
      label: "请求头(JSON)",
      key: "headersText",
      value: '{"Authorization":"x"}',
      transport: "http",
    },
  ] as const)(
    "$label 编辑经整对象上抛对应键",
    ({ label, key, value, transport }) => {
      const onDraftChange = vi.fn();
      renderPanel(
        baseProps({
          onDraftChange,
          draft:
            transport === "http"
              ? { ...MCP_DRAFT, transport: "streamable_http" }
              : MCP_DRAFT,
        }),
      );

      fireEvent.change(screen.getByLabelText(label), {
        target: { value },
      });

      expect(onDraftChange).toHaveBeenCalledWith(
        expect.objectContaining({ [key]: value }),
      );
    },
  );

  it("团队开关切换经整对象上抛翻转后的 isTeamDeveloped", () => {
    const onDraftChange = vi.fn();
    renderPanel(baseProps({ onDraftChange }));

    fireEvent.click(screen.getByRole("switch", { name: "本团队开发" }));

    expect(onDraftChange).toHaveBeenCalledWith(
      expect.objectContaining({ isTeamDeveloped: true }),
    );
  });

  it("保存/放弃按钮回调直转", () => {
    const props = baseProps();
    renderPanel(props);

    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    fireEvent.click(screen.getByRole("button", { name: "放弃改动" }));

    expect(props.onSave).toHaveBeenCalledTimes(1);
    expect(props.onDiscard).toHaveBeenCalledTimes(1);
  });

  it.each([
    { label: "名称", id: "tool-name", transport: "stdio" },
    { label: "服务地址", id: "tool-url", transport: "http" },
    { label: "请求头(JSON)", id: "tool-headers", transport: "http" },
    { label: "启动命令", id: "tool-command", transport: "stdio" },
    { label: "启动参数(JSON 数组)", id: "tool-args", transport: "stdio" },
    { label: "环境变量(JSON)", id: "tool-env", transport: "stdio" },
  ] as const)("%s 输入标记 aria-invalid", ({ id, transport }) => {
    renderPanel(
      baseProps({
        fieldErrors: new Set([
          "name",
          "url",
          "headers",
          "command",
          "args",
          "env",
        ]),
        draft:
          transport === "http"
            ? { ...MCP_DRAFT, transport: "streamable_http" }
            : MCP_DRAFT,
      }),
    );

    expect(document.getElementById(id)?.getAttribute("aria-invalid")).toBe(
      "true",
    );
  });

  it("HTTP 草稿错误字段描边主警示色,服务地址/请求头错误文案就地呈现", () => {
    renderPanel(
      baseProps({
        fieldErrors: new Set(["url", "headers"]),
        draft: { ...MCP_DRAFT, transport: "streamable_http" },
      }),
    );

    expect(
      (screen.getByLabelText("服务地址") as HTMLElement).className,
    ).toContain("border-destructive");
    expect(
      (screen.getByLabelText("请求头(JSON)") as HTMLElement).className,
    ).toContain("border-destructive");
    expect(screen.getByText("请填写服务地址")).toBeDefined();
    expect(screen.getByText("请求头须为合法 JSON 对象")).toBeDefined();
  });

  it("stdio 草稿错误文案就地呈现", () => {
    renderPanel(
      baseProps({
        fieldErrors: new Set(["command", "args", "env"]),
      }),
    );

    expect(
      (screen.getByLabelText("启动命令") as HTMLElement).className,
    ).toContain("border-destructive");
    expect(
      (screen.getByLabelText("启动参数(JSON 数组)") as HTMLElement).className,
    ).toContain("border-destructive");
    expect(
      (screen.getByLabelText("环境变量(JSON)") as HTMLElement).className,
    ).toContain("border-destructive");
    expect(screen.getByText("请填写启动命令")).toBeDefined();
    expect(screen.getByText("启动参数须为合法 JSON 数组")).toBeDefined();
    expect(screen.getByText("环境变量须为合法 JSON 对象")).toBeDefined();
  });

  it("名称错误输入描边主警示色", () => {
    renderPanel(baseProps({ fieldErrors: new Set(["name"]) }));

    expect((screen.getByLabelText("名称") as HTMLElement).className).toContain(
      "border-destructive",
    );
  });

  it("无字段错误:错误文案不渲染,名称输入描边中性色", () => {
    renderPanel(baseProps());

    expect(screen.queryByText("请填写工具名称")).toBeNull();
    expect(screen.queryByText("请求头须为合法 JSON 对象")).toBeNull();
    expect((screen.getByLabelText("名称") as HTMLElement).className).toContain(
      "border-input",
    );
  });

  it("编辑既有 mcp 工具:呈现启停开关(未启用标签),切换上抛 onToggle", () => {
    const onToggle = vi.fn();
    renderPanel(baseProps({ onToggle }));

    const toggle = screen.getByRole("switch", { name: "未启用" });
    expect(toggle).toBeDefined();

    fireEvent.click(toggle);

    expect(onToggle).toHaveBeenCalledWith(MCP_TOOL, true);
  });
});
