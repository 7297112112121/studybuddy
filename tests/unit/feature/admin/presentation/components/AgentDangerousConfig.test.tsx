/**
 * 高危配置折叠区测试(受控字段 + 内部展开 UI 态):默认收起、首次展开经
 * 警示确认层、展开后自由收放、恢复默认与字段上抛、界限提示开闭区间、
 * 字段错误与禁用态;真实链路归接口轨与 e2e 轨。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import AgentDangerousConfig from "@/feature/admin/presentation/components/AgentDangerousConfig";
import type { AgentContextConfigView } from "@/feature/admin/validation";
import { AGENT_CHAT_CONFIG_DEFAULTS } from "@/feature/admin/domain/agent-config";
import adminMessages from "@/share/locales/zh-CN/admin.json";

afterEach(cleanup);

const CONTEXT: AgentContextConfigView = {
  ...AGENT_CHAT_CONFIG_DEFAULTS.contextConfig,
};

type Props = Parameters<typeof AgentDangerousConfig>[0];

function baseProps(overrides: Partial<Props> = {}): Props {
  return {
    context: CONTEXT,
    stopOnReject: false,
    interruptionRaiseCancelledError: false,
    modifiedFields: new Set<string>(),
    fieldErrors: new Set<string>(),
    disabled: false,
    onChangeContext: vi.fn(),
    onChangeReact: vi.fn(),
    onResetDefaults: vi.fn(),
    ...overrides,
  };
}

function renderProps(props: Props) {
  render(
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      <AgentDangerousConfig {...props} />
    </NextIntlClientProvider>,
  );
}

/** 走完整确认链路展开高危区,返回装配好的 props。 */
function renderExpanded(overrides: Partial<Props> = {}): Props {
  const props = baseProps(overrides);
  renderProps(props);
  fireEvent.click(screen.getByText("高级配置(高危)"));
  fireEvent.click(screen.getByRole("button", { name: "我已了解,展开编辑" }));
  return props;
}

describe("AgentDangerousConfig 高危配置折叠区", () => {
  it("默认收起:比例与模板字段不可见,标题在场", () => {
    renderProps(baseProps());

    expect(screen.queryByLabelText("压缩触发比例")).toBeNull();
    expect(screen.queryByLabelText("压缩提示词模板")).toBeNull();
    expect(screen.getByText("高级配置(高危)")).toBeDefined();
    expect(screen.queryByText("恢复框架默认")).toBeNull();
  });

  it("首次点击展开入口:确认层弹出,取消仅关确认层", () => {
    renderProps(baseProps());

    fireEvent.click(screen.getByText("高级配置(高危)"));
    expect(screen.getByText("展开高危配置?")).toBeDefined();
    expect(
      screen.getByText(
        "以下项为 AgentScope 框架底层行为参数,误配可能导致会话异常或上下文丢失。",
      ),
    ).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "取消" }));

    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByLabelText("压缩触发比例")).toBeDefined();
  });

  it("确认后展开:比例/模板/开关字段全部可见,警示文案在场", () => {
    renderExpanded();

    expect(screen.getByLabelText("压缩触发比例")).toBeDefined();
    expect(screen.getByLabelText("压缩保留比例")).toBeDefined();
    expect(screen.getByLabelText("压缩预警缓冲")).toBeDefined();
    expect(screen.getByLabelText("压缩提示词模板")).toBeDefined();
    expect(screen.getByLabelText("摘要模板")).toBeDefined();
    expect(screen.getByLabelText("摘要结构(JSON)")).toBeDefined();
    expect(screen.getByLabelText("工具被拒即停")).toBeDefined();
    expect(screen.getByLabelText("中断后上抛取消")).toBeDefined();
    expect(screen.getByText("恢复框架默认")).toBeDefined();
    expect(
      screen.getByText(
        "以下配置误配会破坏上下文压缩与中断语义,修改前请确认理解各项含义。",
      ),
    ).toBeDefined();
  });

  it("展开后再点标题:直接收起且不再弹确认层", () => {
    renderExpanded();

    fireEvent.click(screen.getByText("高级配置(高危)"));

    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.queryByLabelText("压缩触发比例")).toBeNull();
  });

  it("确认层经 Escape 关闭:确认层消失且不再重弹", () => {
    renderProps(baseProps());

    fireEvent.click(screen.getByText("高级配置(高危)"));
    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });

    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByLabelText("压缩触发比例")).toBeDefined();
  });

  it("恢复框架默认:点击上抛 onResetDefaults", () => {
    const props = renderExpanded();

    fireEvent.click(screen.getByText("恢复框架默认"));

    expect(props.onResetDefaults).toHaveBeenCalledTimes(1);
  });

  it("比例输入有限值经 onChangeContext 上抛,携带字段键", () => {
    const props = renderExpanded();

    fireEvent.change(screen.getByLabelText("压缩触发比例"), {
      target: { value: "0.5" },
    });

    expect(props.onChangeContext).toHaveBeenCalledTimes(1);
    expect(props.onChangeContext).toHaveBeenCalledWith({ triggerRatio: 0.5 });
  });

  it("比例界限提示区分开闭区间", () => {
    renderExpanded();

    expect(screen.getAllByText("允许范围大于 0 且不超过 0.9").length).toBe(2);
    expect(screen.getByText("允许范围 0 到 1(含)")).toBeDefined();
  });

  it("压缩提示词与摘要模板编辑整值上抛", () => {
    const props = renderExpanded();

    fireEvent.change(screen.getByLabelText("压缩提示词模板"), {
      target: { value: "改过的压缩模板" },
    });
    fireEvent.change(screen.getByLabelText("摘要模板"), {
      target: { value: "改过的摘要模板" },
    });

    expect(props.onChangeContext).toHaveBeenNthCalledWith(1, {
      compressionPrompt: "改过的压缩模板",
    });
    expect(props.onChangeContext).toHaveBeenNthCalledWith(2, {
      summaryTemplate: "改过的摘要模板",
    });
  });

  it("摘要结构合法 JSON 解析后上抛,非法 JSON 不上抛", () => {
    const props = renderExpanded();
    const textarea = screen.getByLabelText(
      "摘要结构(JSON)",
    ) as HTMLTextAreaElement;

    fireEvent.change(textarea, { target: { value: '{"type":"object"}' } });
    expect(props.onChangeContext).toHaveBeenCalledTimes(1);
    expect(props.onChangeContext).toHaveBeenCalledWith({
      summarySchema: { type: "object" },
    });

    fireEvent.change(textarea, { target: { value: "not-json" } });
    expect(props.onChangeContext).toHaveBeenCalledTimes(1);
  });

  it("字段错误就地呈现:比例与摘要结构文案及 aria-invalid", () => {
    renderProps(
      baseProps({
        fieldErrors: new Set([
          "triggerRatio",
          "reserveRatio",
          "contextBufferRatio",
          "summarySchema",
        ]),
      }),
    );
    fireEvent.click(screen.getByText("高级配置(高危)"));
    fireEvent.click(screen.getByRole("button", { name: "我已了解,展开编辑" }));

    expect(screen.getByText("压缩触发比例超出允许范围")).toBeDefined();
    expect(
      screen.getByText("压缩保留比例超出允许范围或未小于触发比例"),
    ).toBeDefined();
    expect(screen.getByText("压缩预警缓冲超出允许范围")).toBeDefined();
    expect(screen.getByText("不是合法的 JSON 结构")).toBeDefined();
    expect(
      (screen.getByLabelText("压缩触发比例") as HTMLInputElement).getAttribute(
        "aria-invalid",
      ),
    ).toBe("true");
    expect(
      (
        screen.getByLabelText("摘要结构(JSON)") as HTMLTextAreaElement
      ).getAttribute("aria-invalid"),
    ).toBe("true");
  });

  it("无字段错误时 aria-invalid 缺省", () => {
    renderExpanded();

    expect(
      (screen.getByLabelText("压缩触发比例") as HTMLInputElement).getAttribute(
        "aria-invalid",
      ),
    ).toBeNull();
  });

  it("工具被拒即停开关:上抛 checked 与另一开关现值", () => {
    const props = renderExpanded({ interruptionRaiseCancelledError: true });

    fireEvent.click(screen.getByLabelText("工具被拒即停"));

    expect(props.onChangeReact).toHaveBeenCalledWith({
      stopOnReject: true,
      interruptionRaiseCancelledError: true,
    });
  });

  it("中断后上抛取消开关:上抛 checked 与工具被拒即停现值", () => {
    const props = renderExpanded({ stopOnReject: true });

    fireEvent.click(screen.getByLabelText("中断后上抛取消"));

    expect(props.onChangeReact).toHaveBeenCalledWith({
      stopOnReject: true,
      interruptionRaiseCancelledError: true,
    });
  });

  it("禁用态:展开入口不可用", () => {
    renderProps(baseProps({ disabled: true }));

    expect(screen.getByText("高级配置(高危)").hasAttribute("disabled")).toBe(
      true,
    );
  });
});
