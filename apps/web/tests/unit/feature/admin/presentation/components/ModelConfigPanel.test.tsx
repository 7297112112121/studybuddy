/**
 * 模型配置主从面板测试(纯 props 驱动):清单/空态/装载失败呈现、表单
 * 字段呈现与整对象上抛、apiKey 编辑占位提示、字段错误与删除阻止提示、
 * 删除确认层;store 编排归 stores/admin.test.ts,真实链路归接口轨与
 * e2e 轨。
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

import ModelConfigPanel from "@/feature/admin/presentation/components/ModelConfigPanel";
import type { ModelConfigDraft } from "@/feature/model-config/domain/model-config-draft";
import adminMessages from "@/share/locales/zh-CN/admin.json";

afterEach(cleanup);

const CONFIG = {
  id: "cfg-1",
  name: "deepseek-主力",
  providerType: "deepseek_credential",
  model: "deepseek-chat",
  credentialId: "cred-1",
  baseUrl: null,
  contextLimit: null,
  createdAt: "2026-12-07T10:00:00",
  updatedAt: "2026-12-07T10:00:00",
};

const DRAFT: ModelConfigDraft = {
  id: "cfg-1",
  name: "deepseek-主力",
  providerType: "deepseek_credential",
  model: "deepseek-chat",
  apiKey: "",
  baseUrl: "",
  contextLimit: "",
};

const CREDENTIAL_TYPES = [
  { type: "deepseek_credential", title: "DeepSeek API" },
  { type: "openai_credential", title: "OpenAI API" },
];

type PanelProps = Parameters<typeof ModelConfigPanel>[0];

function baseProps(overrides: Partial<PanelProps> = {}): PanelProps {
  return {
    configs: [CONFIG],
    credentialTypes: CREDENTIAL_TYPES,
    selectedId: "cfg-1",
    draft: DRAFT,
    saveError: false,
    deleting: false,
    deleteError: false,
    deleteBlocked: false,
    fieldErrors: new Set<string>(),
    loadError: false,
    onSelect: vi.fn(),
    onCreate: vi.fn(),
    onDraftChange: vi.fn(),
    onSave: vi.fn(),
    onDiscard: vi.fn(),
    onDelete: vi.fn(),
    onRetry: vi.fn(),
    ...overrides,
  };
}

function renderPanel(props: PanelProps) {
  render(
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      <ModelConfigPanel {...props} />
    </NextIntlClientProvider>,
  );
}

describe("ModelConfigPanel 主从面板", () => {
  it("无选中项呈现空态引导,清单空呈现空态", () => {
    renderPanel(baseProps({ selectedId: null, draft: null, configs: [] }));

    expect(screen.getByText("从左侧选择一个模型配置,或新建一个")).toBeDefined();
    expect(screen.getByText("暂无模型配置")).toBeDefined();
  });

  it("清单项呈现名称与类型/模型摘要,装载失败呈现错误条与重试", () => {
    renderPanel(
      baseProps({
        loadError: true,
        configs: [],
        draft: null,
        selectedId: null,
      }),
    );

    expect(screen.getByText("模型配置加载失败")).toBeDefined();
    expect(screen.getByRole("button", { name: "重试" })).toBeDefined();
    expect(screen.queryByText("deepseek-主力")).toBeNull();
  });

  it("表单字段呈现:名称/类型/模型名/API Key/Base URL,类型下拉来自注册表", () => {
    renderPanel(baseProps());

    expect((screen.getByLabelText("配置名称") as HTMLInputElement).value).toBe(
      "deepseek-主力",
    );
    const typeSelect = screen.getByLabelText("供应商类型") as HTMLSelectElement;
    expect(typeSelect.value).toBe("deepseek_credential");
    const optionTexts = Array.from(typeSelect.options).map(
      (option) => option.textContent,
    );
    expect(optionTexts).toContain("DeepSeek API");
    expect(optionTexts).toContain("OpenAI API");
    expect((screen.getByLabelText("模型名称") as HTMLInputElement).value).toBe(
      "deepseek-chat",
    );
    expect(
      (screen.getByLabelText("模型 API Key") as HTMLInputElement).value,
    ).toBe("");
    expect(
      screen.getByPlaceholderText("编辑时留空 = 保留旧密钥"),
    ).toBeDefined();
  });

  it("编辑名称经整对象上抛", () => {
    const onDraftChange = vi.fn();
    renderPanel(baseProps({ onDraftChange }));

    fireEvent.change(screen.getByLabelText("配置名称"), {
      target: { value: "deepseek-改" },
    });

    expect(onDraftChange).toHaveBeenCalledTimes(1);
    const next = onDraftChange.mock.calls[0]?.[0] as ModelConfigDraft;
    expect(next.name).toBe("deepseek-改");
    expect(next.model).toBe(DRAFT.model);
  });

  it("字段错误就地呈现:必填拦截文案", () => {
    renderPanel(
      baseProps({
        fieldErrors: new Set(["name", "providerType", "apiKey"]),
      }),
    );

    expect(screen.getByText("请填写配置名称")).toBeDefined();
    expect(screen.getByText("须选择供应商类型")).toBeDefined();
    expect(screen.getByText("新建须填写 API Key")).toBeDefined();
  });

  it("删除被绑定阻止:呈现专用提示条", () => {
    renderPanel(baseProps({ deleteBlocked: true, deleteError: true }));

    expect(
      screen.getByText("该配置仍被 Agent 绑定,请先在 Agent 设置中更换模型"),
    ).toBeDefined();
    expect(screen.queryByText("删除失败,请重试")).toBeNull();
  });

  it("新建态:无删除入口与密钥占位提示", () => {
    renderPanel(
      baseProps({
        selectedId: "new",
        draft: {
          id: "new",
          name: "",
          providerType: "",
          model: "",
          apiKey: "",
          baseUrl: "",
          contextLimit: "",
        },
      }),
    );

    expect(screen.queryByRole("button", { name: "删除" })).toBeNull();
    expect(screen.queryByPlaceholderText("编辑时留空 = 保留旧密钥")).toBeNull();
    expect(screen.getByRole("button", { name: "保存" })).toBeDefined();
    const item = screen.getByText("deepseek-主力").closest("button");
    expect(item?.className.split(" ")).toContain("border-transparent");
  });

  it("清单项呈现类型/模型摘要与选中高亮,类型下拉含缺省项", () => {
    renderPanel(
      baseProps({
        configs: [
          CONFIG,
          { ...CONFIG, id: "cfg-2", name: "openai-备用", model: "gpt-4o" },
        ],
      }),
    );

    expect(
      screen.getByText("deepseek_credential / deepseek-chat"),
    ).toBeDefined();
    const activeItem = screen
      .getByText("deepseek_credential / deepseek-chat")
      .closest("button");
    const inactiveItem = screen
      .getByText("deepseek_credential / gpt-4o")
      .closest("button");
    expect(activeItem?.className.split(" ")).toContain("border-primary");
    expect(inactiveItem?.className.split(" ")).not.toContain("border-primary");
    const typeSelect = screen.getByLabelText("供应商类型") as HTMLSelectElement;
    expect(
      Array.from(typeSelect.options).some(
        (option) => option.textContent === "请选择供应商类型",
      ),
    ).toBe(true);
  });

  it("过渡态:无选中项但草稿在场,按编辑语义呈现占位与删除入口", () => {
    renderPanel(baseProps({ selectedId: null, draft: DRAFT }));

    expect(
      screen.getByPlaceholderText("编辑时留空 = 保留旧密钥"),
    ).toBeDefined();
    expect(screen.getByRole("button", { name: "删除" })).toBeDefined();
  });

  it("模型名称/API Key/Base URL 编辑整对象上抛", () => {
    const onDraftChange = vi.fn();
    renderPanel(baseProps({ onDraftChange }));

    fireEvent.change(screen.getByLabelText("模型名称"), {
      target: { value: "deepseek-v2" },
    });
    fireEvent.change(screen.getByLabelText("模型 API Key"), {
      target: { value: "sk-new" },
    });
    fireEvent.change(screen.getByLabelText("API Base URL(可选)"), {
      target: { value: "https://api.example.com" },
    });

    const model = onDraftChange.mock.calls[0]?.[0] as ModelConfigDraft;
    expect(model.model).toBe("deepseek-v2");
    const apiKey = onDraftChange.mock.calls[1]?.[0] as ModelConfigDraft;
    expect(apiKey.apiKey).toBe("sk-new");
    const baseUrl = onDraftChange.mock.calls[2]?.[0] as ModelConfigDraft;
    expect(baseUrl.baseUrl).toBe("https://api.example.com");
    expect(baseUrl.name).toBe(DRAFT.name);
  });

  it("供应商类型改选整对象上抛", () => {
    const onDraftChange = vi.fn();
    renderPanel(baseProps({ onDraftChange }));

    fireEvent.change(screen.getByLabelText("供应商类型"), {
      target: { value: "openai_credential" },
    });

    const next = onDraftChange.mock.calls[0]?.[0] as ModelConfigDraft;
    expect(next.providerType).toBe("openai_credential");
    expect(next.name).toBe(DRAFT.name);
  });

  it("字段错误描边主警戒色与 aria-invalid,缺省态无标记", () => {
    renderPanel(
      baseProps({
        fieldErrors: new Set(["name", "model", "apiKey", "providerType"]),
      }),
    );
    const nameField = screen.getByLabelText("配置名称") as HTMLInputElement;
    const modelField = screen.getByLabelText("模型名称") as HTMLInputElement;
    const apiKeyField = screen.getByLabelText(
      "模型 API Key",
    ) as HTMLInputElement;
    const typeSelect = screen.getByLabelText("供应商类型") as HTMLSelectElement;
    expect(nameField.className).toContain("border-destructive");
    expect(modelField.className).toContain("border-destructive");
    expect(apiKeyField.className).toContain("border-destructive");
    expect(typeSelect.className).toContain("border-destructive");
    expect(nameField.getAttribute("aria-invalid")).toBe("true");
    expect(modelField.getAttribute("aria-invalid")).toBe("true");
    expect(apiKeyField.getAttribute("aria-invalid")).toBe("true");
    expect(typeSelect.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("请填写配置名称")).toBeDefined();
    expect(screen.getByText("请填写模型名称")).toBeDefined();
    expect(screen.getByText("新建须填写 API Key")).toBeDefined();

    cleanup();
    renderPanel(baseProps());
    const withoutError = screen.getByLabelText("模型名称") as HTMLInputElement;
    expect(withoutError.className).toContain("border-input");
    expect(withoutError.getAttribute("aria-invalid")).toBeNull();
    expect(
      (screen.getByLabelText("配置名称") as HTMLInputElement).className.split(
        " ",
      ),
    ).toContain("h-10");
    expect(
      (
        screen.getByLabelText("模型 API Key") as HTMLInputElement
      ).className.split(" "),
    ).toContain("h-10");
    expect(
      (
        screen.getByLabelText("供应商类型") as HTMLSelectElement
      ).className.split(" "),
    ).toContain("h-10");
    expect(
      (screen.getByLabelText("供应商类型") as HTMLSelectElement).getAttribute(
        "aria-invalid",
      ),
    ).toBeNull();
    expect(
      (screen.getByLabelText("配置名称") as HTMLInputElement).getAttribute(
        "aria-invalid",
      ),
    ).toBeNull();
    expect(
      (screen.getByLabelText("模型 API Key") as HTMLInputElement).getAttribute(
        "aria-invalid",
      ),
    ).toBeNull();
    expect(screen.queryByText("请填写模型名称")).toBeNull();
  });

  it("删除确认层经 Escape 关闭", () => {
    renderPanel(baseProps());

    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });

    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("提示条缺省态:无删除阻止/保存失败/删除失败文案", () => {
    renderPanel(baseProps());

    expect(
      screen.queryByText("该配置仍被 Agent 绑定,请先在 Agent 设置中更换模型"),
    ).toBeNull();
    expect(screen.queryByText("保存失败,请稍后重试")).toBeNull();
    expect(screen.queryByText("删除失败,请重试")).toBeNull();
  });

  it("保存失败条就地呈现", () => {
    renderPanel(baseProps({ saveError: true }));

    expect(screen.getByText("保存失败,请稍后重试")).toBeDefined();
  });

  it("删除失败条在未被绑定时呈现", () => {
    renderPanel(baseProps({ deleteError: true }));

    expect(screen.getByText("删除失败,请重试")).toBeDefined();
  });

  it("删除确认层取消:仅关闭不触发删除,描述含配置名", () => {
    const onDelete = vi.fn();
    renderPanel(baseProps({ onDelete }));

    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    const dialog = screen.getByRole("alertdialog");
    expect(
      within(dialog).getByText(
        "将删除「deepseek-主力」及其框架凭据,不可恢复。",
      ),
    ).toBeDefined();
    fireEvent.click(within(dialog).getByRole("button", { name: "取消" }));

    expect(onDelete).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("删除进行中:确认按钮禁用防双发", () => {
    renderPanel(baseProps({ deleting: true }));

    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    const dialog = screen.getByRole("alertdialog");
    expect(
      (
        within(dialog).getByRole("button", {
          name: "删除",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });

  it("新建入口:点击触发 onCreate,清单项点击触发 onSelect", () => {
    const props = baseProps();
    renderPanel(props);

    fireEvent.click(screen.getByRole("button", { name: "新建模型配置" }));
    fireEvent.click(screen.getByText("deepseek-主力"));

    expect(props.onCreate).toHaveBeenCalledTimes(1);
    expect(props.onSelect).toHaveBeenCalledWith("cfg-1");
  });

  it("删除经确认层:确认后触发删除回调", () => {
    const onDelete = vi.fn();
    renderPanel(baseProps({ onDelete }));

    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText("确认删除该模型配置?")).toBeDefined();

    fireEvent.click(within(dialog).getByRole("button", { name: "删除" }));

    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("保存与放弃回调接线", () => {
    const onSave = vi.fn();
    const onDiscard = vi.fn();
    renderPanel(baseProps({ onSave, onDiscard }));

    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    fireEvent.click(screen.getByRole("button", { name: "放弃改动" }));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onDiscard).toHaveBeenCalledTimes(1);
  });
});
