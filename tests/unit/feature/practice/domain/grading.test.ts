/**
 * 批改纯函数单测(src/feature/practice/domain/grading):零桩直测,
 * 证批改点列归一与三值判定推导语义(proposal BR-03/D-04);真实批改
 * 链路归接口轨真依赖直调(AI 调用桩接在 agent-client 边界)。
 */
import { describe, expect, it } from "vitest";

import { ApiError } from "@/config/error";
import {
  deriveShortAnswerVerdict,
  normalizeGradingPoints,
  type GradingPoint,
} from "@/feature/practice/domain/grading";

function point(overrides: Partial<GradingPoint> = {}): GradingPoint {
  return {
    answered: true,
    pointText: "要点占位",
    comment: "已答上,表述清晰。",
    ...overrides,
  };
}

describe("normalizeGradingPoints(批改点列规整)", () => {
  it("正常点列:原样保序输出", () => {
    const points = [
      point({ pointText: "要点A" }),
      point({ answered: false, pointText: "要点B", comment: "未答上" }),
    ];
    expect(normalizeGradingPoints(points)).toEqual(points);
  });

  it("空 pointText 条目被剔除", () => {
    const points = [point({ pointText: "" }), point({ pointText: "要点A" })];
    expect(normalizeGradingPoints(points)).toEqual([
      point({ pointText: "要点A" }),
    ]);
  });

  it("空 comment 条目被剔除", () => {
    const points = [point({ comment: "" }), point({ pointText: "要点A" })];
    expect(normalizeGradingPoints(points)).toEqual([
      point({ pointText: "要点A" }),
    ]);
  });

  it("重复要点文本去重保首序", () => {
    const points = [
      point({ pointText: "要点A", comment: "第一次" }),
      point({ pointText: "要点A", comment: "第二次" }),
      point({ answered: false, pointText: "要点B", comment: "未答上" }),
    ];
    expect(normalizeGradingPoints(points)).toEqual([
      point({ pointText: "要点A", comment: "第一次" }),
      point({ answered: false, pointText: "要点B", comment: "未答上" }),
    ]);
  });

  it("空点列规整 → 空数组", () => {
    expect(normalizeGradingPoints([])).toEqual([]);
  });
});

describe("deriveShortAnswerVerdict(三值判定推导,D-04)", () => {
  it("全部要点答上 → correct(BR-03)", () => {
    expect(
      deriveShortAnswerVerdict([point(), point({ pointText: "要点B" })]),
    ).toBe("correct");
  });

  it("部分要点答上 → partial(BR-03)", () => {
    expect(
      deriveShortAnswerVerdict([
        point(),
        point({ answered: false, pointText: "要点B", comment: "未答上" }),
      ]),
    ).toBe("partial");
  });

  it("全部要点未答上 → wrong(BR-03)", () => {
    expect(
      deriveShortAnswerVerdict([
        point({ answered: false, pointText: "要点A", comment: "未答上" }),
        point({ answered: false, pointText: "要点B", comment: "未答上" }),
      ]),
    ).toBe("wrong");
  });

  it("空点列抛 INVALID_INPUT(防御:无要点题不可批改)", () => {
    expect(() => deriveShortAnswerVerdict([])).toThrow(ApiError);
  });
});
