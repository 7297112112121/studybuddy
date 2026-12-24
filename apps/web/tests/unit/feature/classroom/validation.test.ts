/**
 * 课堂草稿 wire 契约单测:语言档位四档逐一接受/未知拒收、64KB 边界、
 * 空内容允许、读端点复验可空载荷。纯函数零桩直测(单元测试纪律)。
 */
import { describe, expect, it } from "vitest";

import {
  CLASSROOM_CONTENT_MAX,
  CLASSROOM_INTERACTIVE_INPUT_MAX,
  CLASSROOM_LANGUAGES,
  CLASSROOM_NAME_MAX,
  CLASSROOM_RUN_KEEP_COUNT,
  CLASSROOM_RUN_OUTPUT_MAX,
  CLASSROOM_RUN_TIMEOUT_MS,
  CLASSROOM_RUN_WALL_MAX_MS,
  classroomCodeListItemSchema,
  classroomCodeListViewSchema,
  classroomCodeNameSchema,
  classroomCodeViewSchema,
  classroomRunInputMessageSchema,
  classroomRunInputSchema,
  classroomRunStartViewSchema,
  classroomRunStreamEventSchema,
  classroomRunTerminateInputSchema,
  classroomRunViewSchema,
  createClassroomCodeInputSchema,
  isRunnableLanguage,
  lastOpenedCodeInputSchema,
  saveClassroomCodeInputSchema,
  type ClassroomLanguage,
} from "@/feature/classroom/validation";

describe("课堂代码名称契约", () => {
  it("接受常规名称且输出为去首尾空白后的入库形态", () => {
    const parsed = classroomCodeNameSchema.safeParse("  两数之和  ");
    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data).toBe("两数之和");
  });

  it("接受恰为 50 字符的名称(上限边界)", () => {
    expect(
      classroomCodeNameSchema.safeParse("a".repeat(CLASSROOM_NAME_MAX)).success,
    ).toBe(true);
  });

  it("拒绝 trim 后空串名称,文案键为 nameRequired(空格不算名称)", () => {
    const parsed = classroomCodeNameSchema.safeParse("   ");
    expect(parsed.success).toBe(false);
    expect(parsed.success === false && parsed.error.issues[0].message).toBe(
      "classroom.error.nameRequired",
    );
  });

  it("拒绝超 50 字符名称,文案键为 nameTooLong", () => {
    const parsed = classroomCodeNameSchema.safeParse(
      "a".repeat(CLASSROOM_NAME_MAX + 1),
    );
    expect(parsed.success).toBe(false);
    expect(parsed.success === false && parsed.error.issues[0].message).toBe(
      "classroom.error.nameTooLong",
    );
  });
});

describe("课堂代码新建入参契约", () => {
  it("接受含合法名称的入参", () => {
    expect(
      createClassroomCodeInputSchema.safeParse({ name: "排序练习" }).success,
    ).toBe(true);
  });

  it("拒绝缺名称的入参", () => {
    expect(createClassroomCodeInputSchema.safeParse({}).success).toBe(false);
  });
});

describe("课堂代码列表视图契约", () => {
  it("接受空列表与空指针(空态判定锚名下无任何代码)", () => {
    const view = { items: [], lastOpenedCodeId: null };
    expect(classroomCodeListViewSchema.safeParse(view).success).toBe(true);
  });

  it("接受含列表项与指针的完整视图", () => {
    const view = {
      items: [
        {
          id: "c1",
          name: "排序练习",
          language: "python",
          updatedAt: "2026-12-13T00:00:00.000Z",
        },
      ],
      lastOpenedCodeId: "c1",
    };
    expect(classroomCodeListItemSchema.safeParse(view.items[0]).success).toBe(
      true,
    );
    expect(classroomCodeListViewSchema.safeParse(view).success).toBe(true);
  });

  it("拒绝缺 lastOpenedCodeId 的视图(指针字段必在,空值即 null)", () => {
    const view = { items: [] };
    expect(classroomCodeListViewSchema.safeParse(view).success).toBe(false);
  });
});

describe("课堂代码按份视图契约", () => {
  it("接受完整视图:content 可空即空内容", () => {
    const view = {
      id: "c1",
      name: "排序练习",
      content: null,
      language: "cpp",
      updatedAt: "2026-12-13T00:00:00.000Z",
    };
    expect(classroomCodeViewSchema.safeParse(view).success).toBe(true);
  });

  it("拒绝缺 name 的视图", () => {
    const view = {
      id: "c1",
      content: "x",
      language: "python",
      updatedAt: "2026-12-13T00:00:00.000Z",
    };
    expect(classroomCodeViewSchema.safeParse(view).success).toBe(false);
  });
});

describe("课堂代码按份保存入参契约", () => {
  it.each(CLASSROOM_LANGUAGES)("接受语言档位 %s 的按份保存入参", (language) => {
    const parsed = saveClassroomCodeInputSchema.safeParse({
      content: "print(1)",
      language,
    });
    expect(parsed.success).toBe(true);
  });

  it("内容恰为 64KB 上限接受,超一字节拒收", () => {
    const boundary = "a".repeat(CLASSROOM_CONTENT_MAX);
    expect(
      saveClassroomCodeInputSchema.safeParse({
        content: boundary,
        language: "python",
      }).success,
    ).toBe(true);
    expect(
      saveClassroomCodeInputSchema.safeParse({
        content: `${boundary}a`,
        language: "python",
      }).success,
    ).toBe(false);
  });

  it("接受空内容(空内容不是空态)", () => {
    expect(
      saveClassroomCodeInputSchema.safeParse({
        content: "",
        language: "java",
      }).success,
    ).toBe(true);
  });
});

describe("上次打开指针入参契约", () => {
  it("接受指向具体代码的指针", () => {
    expect(lastOpenedCodeInputSchema.safeParse({ codeId: "c1" }).success).toBe(
      true,
    );
  });

  it("接受空指针(清除语义)", () => {
    expect(lastOpenedCodeInputSchema.safeParse({ codeId: null }).success).toBe(
      true,
    );
  });

  it("拒绝缺 codeId 字段的入参", () => {
    expect(lastOpenedCodeInputSchema.safeParse({}).success).toBe(false);
  });
});

// 锁定用例(运行界限常量字面值与集合词汇):改动即有意变更,须同步本测试。
describe("课堂代码运行契约", () => {
  it("运行超时上限字面锁定为 10000 毫秒", () => {
    expect(CLASSROOM_RUN_TIMEOUT_MS).toBe(10000);
  });

  it("运行输出单侧上限字面锁定为 64KB", () => {
    expect(CLASSROOM_RUN_OUTPUT_MAX).toBe(65536);
  });

  it("运行记录滚动保留条数字面锁定为 10", () => {
    expect(CLASSROOM_RUN_KEEP_COUNT).toBe(10);
  });

  it.each(CLASSROOM_LANGUAGES)(
    "语言档位 %s 在可运行集合内",
    (language: ClassroomLanguage) => {
      expect(isRunnableLanguage(language)).toBe(true);
    },
  );

  it("集合外语言判定不可运行(防御分支,当前配置下四档全支持)", () => {
    expect(isRunnableLanguage("ruby" as ClassroomLanguage)).toBe(false);
  });

  it("接受合法运行入参(代码 id+语言+内容快照)", () => {
    expect(
      classroomRunInputSchema.safeParse({
        codeId: "c1",
        language: "python",
        content: "print(1)",
      }).success,
    ).toBe(true);
  });

  it("拒绝超 64KB 内容的运行入参(内容上限沿用)", () => {
    expect(
      classroomRunInputSchema.safeParse({
        codeId: "c1",
        language: "python",
        content: "a".repeat(CLASSROOM_CONTENT_MAX + 1),
      }).success,
    ).toBe(false);
  });

  it("拒绝语言档位外的运行入参", () => {
    expect(
      classroomRunInputSchema.safeParse({
        codeId: "c1",
        language: "ruby",
        content: "x",
      }).success,
    ).toBe(false);
  });

  it("拒绝缺内容快照的运行入参", () => {
    expect(
      classroomRunInputSchema.safeParse({ codeId: "c1", language: "python" })
        .success,
    ).toBe(false);
  });

  it("接受完整运行结果视图(stdout/stderr/message 可空)", () => {
    expect(
      classroomRunViewSchema.safeParse({
        runId: "r1",
        status: "completed",
        stdout: "1",
        stderr: null,
        durationMs: 120,
        truncated: false,
        message: null,
      }).success,
    ).toBe(true);
  });

  it("拒绝终态词汇外的运行结果视图", () => {
    expect(
      classroomRunViewSchema.safeParse({
        runId: "r1",
        status: "running",
        stdout: null,
        stderr: null,
        durationMs: 0,
        truncated: false,
        message: null,
      }).success,
    ).toBe(false);
  });

  it("拒绝负时长的运行结果视图", () => {
    expect(
      classroomRunViewSchema.safeParse({
        runId: "r1",
        status: "completed",
        stdout: null,
        stderr: null,
        durationMs: -1,
        truncated: false,
        message: null,
      }).success,
    ).toBe(false);
  });

  it("接受已终止终态的运行结果视图(终止处置词汇)", () => {
    expect(
      classroomRunViewSchema.safeParse({
        runId: "r1",
        status: "terminated",
        stdout: null,
        stderr: null,
        durationMs: 300,
        truncated: false,
        message: null,
      }).success,
    ).toBe(true);
  });
});

// 锁定用例(交互界限常量字面值):改动即有意变更,须同步本测试。
describe("交互会话契约", () => {
  it("交互会话墙钟兜底字面锁定为 60000 毫秒(当前建议值,待确认)", () => {
    expect(CLASSROOM_RUN_WALL_MAX_MS).toBe(60000);
  });

  it("交互会话单次输入上限字面锁定为 2000 字符", () => {
    expect(CLASSROOM_INTERACTIVE_INPUT_MAX).toBe(2000);
  });

  it("接受会话发起响应(会话标识)", () => {
    expect(
      classroomRunStartViewSchema.safeParse({ sessionId: "sess-1" }).success,
    ).toBe(true);
  });

  it("拒绝缺会话标识的发起响应", () => {
    expect(classroomRunStartViewSchema.safeParse({}).success).toBe(false);
  });

  it("接受空串输入提交(等价回车)", () => {
    expect(
      classroomRunInputMessageSchema.safeParse({
        sessionId: "sess-1",
        text: "",
      }).success,
    ).toBe(true);
  });

  it("接受恰为 2000 字符的输入提交(上限边界)", () => {
    expect(
      classroomRunInputMessageSchema.safeParse({
        sessionId: "sess-1",
        text: "a".repeat(CLASSROOM_INTERACTIVE_INPUT_MAX),
      }).success,
    ).toBe(true);
  });

  it("拒绝超 2000 字符的输入提交,文案键为 inputTooLong", () => {
    const parsed = classroomRunInputMessageSchema.safeParse({
      sessionId: "sess-1",
      text: "a".repeat(CLASSROOM_INTERACTIVE_INPUT_MAX + 1),
    });
    expect(parsed.success).toBe(false);
    expect(parsed.success === false && parsed.error.issues[0].message).toBe(
      "classroom.error.inputTooLong",
    );
  });

  it("接受终止入参(会话标识)", () => {
    expect(
      classroomRunTerminateInputSchema.safeParse({ sessionId: "sess-1" })
        .success,
    ).toBe(true);
  });

  it("接受五型下行事件逐一(阶段/输出/等待提示/退出/错误)", () => {
    const events = [
      { type: "stage", stage: "run" },
      { type: "output", stream: "stdout", chunk: "1" },
      { type: "waitingHint" },
      { type: "exit", status: "completed", message: null, durationMs: 120 },
      { type: "error", message: "bridge_closed" },
    ];
    for (const event of events) {
      expect(classroomRunStreamEventSchema.safeParse(event).success).toBe(true);
    }
  });

  it("拒绝未知事件类型与未知退出状态的下行事件", () => {
    expect(
      classroomRunStreamEventSchema.safeParse({ type: "mystery" }).success,
    ).toBe(false);
    expect(
      classroomRunStreamEventSchema.safeParse({
        type: "exit",
        status: "running",
        message: null,
        durationMs: 0,
      }).success,
    ).toBe(false);
  });
});
