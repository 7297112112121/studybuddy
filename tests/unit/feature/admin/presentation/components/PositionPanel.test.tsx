/**
 * 职位管理面板测试(纯 props 驱动):清单/空态/装载失败呈现、表单草稿
 * 写回与字段校验就地呈现、提示词计数、新建占位无删除钮、删除确认层;
 * store 编排归 stores/admin.test.ts,真实链路归接口轨。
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

import PositionPanel from "@/feature/admin/presentation/components/PositionPanel";
import type { PositionDraft } from "@/feature/position/domain/position-draft";
import type { PositionView } from "@/feature/position/validation";
import adminMessages from "@/share/locales/zh-CN/admin.json";

afterEach(cleanup);

const POSITION: PositionView = {
  id: "pos-1",
  name: "示例职位甲",
  basePrompt: "提示词原文",
  createdAt: "2026-12-01T10:00:00",
  updatedAt: "2026-12-01T10:00:00",
};

const DRAFT: PositionDraft = {
  id: "pos-1",
  name: "示例职位甲",
  basePrompt: "提示词原文",
};

type PanelProps = Parameters<typeof PositionPanel>[0];

function baseProps(overrides: Partial<PanelProps> = {}): PanelProps {
  return {
    positions: [POSITION],
    selectedId: "pos-1",
    draft: DRAFT,
    saveError: false,
    deleting: false,
    deleteError: false,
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
  return render(
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      <PositionPanel {...props} />
    </NextIntlClientProvider>,
  );
}

describe("PositionPanel 职位管理面板", () => {
  it("无选中项呈现空态引导", () => {
    renderPanel(baseProps({ selectedId: null, draft: null }));

    expect(screen.getByText("从左侧选择一个职位,或新建一个")).toBeDefined();
  });

  it("清单渲染名称与创建时间", () => {
    renderPanel(baseProps());

    expect(screen.getByText("示例职位甲")).toBeDefined();
    expect(screen.getByText(/创建于/)).toBeDefined();
  });

  it("空清单呈现空清单文案", () => {
    renderPanel(baseProps({ positions: [] }));

    expect(screen.getByText("暂无职位")).toBeDefined();
  });

  it("装载失败呈现错误条与重试钮,重试转 onRetry", () => {
    const onRetry = vi.fn();
    renderPanel(baseProps({ loadError: true, onRetry }));

    expect(screen.getByText("职位清单加载失败")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "重试" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("名称输入草稿写回(onDraftChange 携合并草稿)", () => {
    const onDraftChange = vi.fn();
    renderPanel(baseProps({ onDraftChange }));

    fireEvent.change(screen.getByLabelText("职位名称"), {
      target: { value: "新职位名" },
    });

    expect(onDraftChange).toHaveBeenCalledWith({
      ...DRAFT,
      name: "新职位名",
    });
  });

  it("基础提示词输入草稿写回(onDraftChange 携合并草稿)", () => {
    const onDraftChange = vi.fn();
    renderPanel(baseProps({ onDraftChange }));

    fireEvent.change(screen.getByLabelText("基础提示词"), {
      target: { value: "新提示词" },
    });

    expect(onDraftChange).toHaveBeenCalledWith({
      ...DRAFT,
      basePrompt: "新提示词",
    });
  });

  it("字段校验失败就地呈现对应文案并标注 aria-invalid", () => {
    renderPanel(baseProps({ fieldErrors: new Set(["name", "basePrompt"]) }));

    expect(screen.getByText("职位名称需为 1–20 个字")).toBeDefined();
    expect(screen.getByText("基础提示词需为 1–2000 字")).toBeDefined();
    expect(screen.getByLabelText("职位名称").getAttribute("aria-invalid")).toBe(
      "true",
    );
  });

  it("提示词字数计数呈现(当前长度 / 上限)", () => {
    renderPanel(baseProps());

    expect(screen.getByText("5 / 2000")).toBeDefined();
  });

  it("保存/放弃回调直转;持久项呈现删除钮", () => {
    const onSave = vi.fn();
    const onDiscard = vi.fn();
    renderPanel(baseProps({ onSave, onDiscard }));

    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    fireEvent.click(screen.getByRole("button", { name: "放弃改动" }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onDiscard).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "删除" })).toBeDefined();
  });

  it("新建占位(未命中清单)不呈现删除钮", () => {
    const placeholder: PositionDraft = {
      id: "pos-local-1",
      name: "新建职位",
      basePrompt: "",
    };
    renderPanel(
      baseProps({
        positions: [],
        selectedId: "pos-local-1",
        draft: placeholder,
      }),
    );

    expect(screen.queryByRole("button", { name: "删除" })).toBeNull();
  });

  it("删除确认层:确认转 onDelete,取消收层不删", () => {
    const onDelete = vi.fn();
    renderPanel(baseProps({ onDelete }));

    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText(/删除即移出可选清单/)).toBeDefined();

    fireEvent.click(within(dialog).getByRole("button", { name: "取消" }));
    expect(onDelete).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "删除",
      }),
    );
    expect(onDelete).toHaveBeenCalledTimes(1);
  });
});
