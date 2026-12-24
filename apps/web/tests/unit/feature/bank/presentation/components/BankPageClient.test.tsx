/**
 * 题库页组合层测试:骨架三区域渲染、空态、失败态重试、题目数据渲染;
 * 交互接线(章节选中、清除确认)归编码阶段,接线用例以行为断言呈红。
 * store 以桩状态注入(相邻层桩接), intl 以 zh-CN bank 命名空间包装。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import BankPageClient from "@/feature/bank/presentation/components/BankPageClient";
import bankMessages from "@/share/locales/zh-CN/bank.json";
import type {
  BankQuestionView,
  BankSubjectView,
} from "@/feature/bank/validation";

const storeState = vi.hoisted(() => ({
  tree: [] as unknown[],
  questions: [] as unknown[],
  loadError: false,
  scope: null as { subject: string; chapter: string } | null,
}));
const loadTreeMock = vi.hoisted(() => vi.fn());
const loadQuestionsMock = vi.hoisted(() => vi.fn());
const removeQuestionMock = vi.hoisted(() => vi.fn());
const invalidateAllMock = vi.hoisted(() => vi.fn());

vi.mock("@/feature/bank/presentation/store", () => ({
  useBankStore: Object.assign(
    vi.fn((sel: (s: typeof storeState) => unknown) => sel(storeState)),
    {
      getState: () => ({
        loadTree: loadTreeMock,
        loadQuestions: loadQuestionsMock,
        removeQuestion: removeQuestionMock,
        invalidateAll: invalidateAllMock,
      }),
    },
  ),
}));

afterEach(cleanup);

beforeEach(() => {
  storeState.tree = [];
  storeState.questions = [];
  storeState.loadError = false;
  storeState.scope = null;
  loadTreeMock.mockClear();
  loadQuestionsMock.mockClear();
  removeQuestionMock.mockClear();
  invalidateAllMock.mockClear();
});

function renderBankPage() {
  return render(
    <NextIntlClientProvider locale="zh-CN" messages={{ bank: bankMessages }}>
      <BankPageClient />
    </NextIntlClientProvider>,
  );
}

const treeFixture: BankSubjectView[] = [
  {
    subject: "计算机网络",
    chapters: [{ chapter: "第三章", count: 2 }],
  },
];

function questionFixture(id: string): BankQuestionView {
  return {
    id,
    questionType: "choice",
    stem: `题目${id}`,
    options: ["甲", "乙"],
    answer: "甲",
    keyPoints: null,
    subject: "计算机网络",
    chapter: "第三章",
  };
}

describe("BankPageClient 骨架渲染", () => {
  it("三区域渲染:侧树、章节概览栏、题目列表容器", () => {
    renderBankPage();
    expect(screen.getByTestId("bank-page")).toBeInTheDocument();
    expect(screen.getByTestId("bank-nav-tree")).toBeInTheDocument();
    expect(screen.getByTestId("bank-chapter-bar")).toBeInTheDocument();
    expect(screen.getByTestId("bank-question-list")).toBeInTheDocument();
  });

  it("空态:树空呈题库空态文案,题目空呈章节空态文案", () => {
    renderBankPage();
    expect(
      screen.getByText("题库还是空的,去和 AI 聊天让它出题吧"),
    ).toBeInTheDocument();
    expect(screen.getByText("本章还没有题目,先让 AI 出题")).toBeInTheDocument();
  });

  it("失败态:loadError 呈 alert 与重试按钮,重试经 store 编排", () => {
    storeState.loadError = true;
    storeState.scope = { subject: "计算机网络", chapter: "第三章" };
    renderBankPage();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "重试" }));
    expect(loadQuestionsMock).toHaveBeenCalledWith("计算机网络", "第三章");
  });

  it("数据渲染:tree 分组呈现科目与章节计数,题目条目呈现题型与题干", () => {
    storeState.tree = treeFixture;
    storeState.questions = [questionFixture("q1"), questionFixture("q2")];
    renderBankPage();
    expect(screen.getByText("计算机网络")).toBeInTheDocument();
    expect(screen.getByText("第三章(2)")).toBeInTheDocument();
    expect(screen.getAllByTestId("bank-question-item")).toHaveLength(2);
    expect(screen.getByText("题目q1")).toBeInTheDocument();
    expect(screen.getAllByTestId("bank-question-type")[0]).toHaveTextContent(
      "选择",
    );
  });
});

describe("BankPageClient 交互接线(归编码阶段,呈红)", () => {
  it("点击章节节点:装载该章题目", () => {
    storeState.tree = treeFixture;
    renderBankPage();
    fireEvent.click(screen.getByTestId("bank-chapter-node"));
    expect(loadQuestionsMock).toHaveBeenCalledWith("计算机网络", "第三章");
  });

  it("练习入口:章节选中后章节栏呈现开始练习,链接透传 scope 查询参数;未选中不呈现", () => {
    renderBankPage();
    expect(screen.queryByTestId("bank-practice-entry")).toBeNull();

    storeState.scope = { subject: "计算机网络", chapter: "第三章" };
    renderBankPage();
    const entry = screen.getByTestId("bank-practice-entry");
    expect(entry).toHaveTextContent("开始练习");
    const link = entry.closest("a");
    expect(link).not.toBeNull();
    expect(link!.getAttribute("href")).toBe(
      `/practice?subject=${encodeURIComponent("计算机网络")}&chapter=${encodeURIComponent("第三章")}`,
    );
  });

  it("点击清除:呈现清除确认后再执行删除", () => {
    storeState.questions = [questionFixture("q1")];
    renderBankPage();
    fireEvent.click(screen.getByTestId("bank-question-delete"));
    expect(screen.getByText("确认清除这道题?")).toBeInTheDocument();
    expect(removeQuestionMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId("bank-question-confirm-delete"));
    expect(removeQuestionMock).toHaveBeenCalledWith("q1");
  });

  it("挂载即装载科目树;侧树标注与章节栏标题两分支呈现", () => {
    renderBankPage();
    expect(loadTreeMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText("科目章节")).toBeInTheDocument();
    expect(screen.getByText("章节概览")).toBeInTheDocument();

    storeState.scope = { subject: "计算机网络", chapter: "第三章" };
    cleanup();
    renderBankPage();
    expect(screen.getByText("计算机网络 · 第三章")).toBeInTheDocument();
  });
});
