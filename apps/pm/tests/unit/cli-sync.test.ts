/**
 * CLI 纯逻辑单测(ITEM-3;AC-1/2/3/5 的 CLI 侧判定与引导)。
 * 被测载体 apps/pm/cli/*.mjs(零依赖 node 原生,tsconfig allowJs 直导)。
 */
import { describe, expect, it } from "vitest";

import { loadConfig } from "../../cli/config.mjs";
import { missingConfigGuide } from "../../cli/guide.mjs";
import { selectChangedFiles } from "../../cli/sync-commit.mjs";
import { decideAction } from "../../cli/sync-pull.mjs";
import { fingerprint, loadState } from "../../cli/state.mjs";

describe("CLI 配置与引导(BR-03/AC-5)", () => {
  it("配置缺失返回 null 而不抛(引导归 guide)", async () => {
    await expect(loadConfig()).resolves.toBeNull();
  });

  it("缺失引导含子命令名、配置路径、字段与获取步骤", () => {
    const guide = missingConfigGuide("pull");
    expect(guide).toContain("pull");
    expect(guide).toContain(".studybuddy");
    expect(guide).toContain("serverUrl");
    expect(guide).toContain("token");
    expect(guide).toContain("管理端");
  });
});

describe("基线指纹(BR-01/BR-06)", () => {
  it("fingerprint 为 SHA-256 十六进制摘要", async () => {
    await expect(fingerprint("abc")).resolves.toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("基线缺失归空态(空投影语义)", async () => {
    await expect(loadState("/nonexistent-root")).resolves.toEqual({
      files: {},
    });
  });
});

describe("拉取单文件落盘决策(BR-01/Boundary-4)", () => {
  it("服务端有+本地未改→write", () => {
    expect(
      decideAction({ serverHas: true, localExists: true, localChanged: false }),
    ).toBe("write");
  });

  it("服务端有+本地无→write", () => {
    expect(
      decideAction({
        serverHas: true,
        localExists: false,
        localChanged: false,
      }),
    ).toBe("write");
  });

  it("服务端有+本地已改→skip(绝不覆盖,BR-01)", () => {
    expect(
      decideAction({ serverHas: true, localExists: true, localChanged: true }),
    ).toBe("skip");
  });

  it("服务端无+本地未改→delete(镜像删除)", () => {
    expect(
      decideAction({
        serverHas: false,
        localExists: true,
        localChanged: false,
      }),
    ).toBe("delete");
  });

  it("服务端无+本地已改(含本地新文件)→keep", () => {
    expect(
      decideAction({ serverHas: false, localExists: true, localChanged: true }),
    ).toBe("keep");
  });
});

describe("提交改动集选取(BR-07)", () => {
  it("指纹不一致或基线缺失入选", async () => {
    const state = {
      files: {
        "docs/a.md": {
          hash: "stale",
          dir: "docs",
          name: "a",
          path: "content.md",
          version: 1,
        },
      },
    };
    const locals = { "docs/a.md": "new", "docs/b.md": "brand-new-file" };
    await expect(selectChangedFiles(locals, state)).resolves.toEqual([
      "docs/a.md",
      "docs/b.md",
    ]);
  });

  it("指纹一致不入选", async () => {
    const hash = (await fingerprint("same")) as unknown as string;
    const state = {
      files: {
        "docs/a.md": {
          hash,
          dir: "docs",
          name: "a",
          path: "content.md",
          version: 2,
        },
      },
    };
    await expect(
      selectChangedFiles({ "docs/a.md": "same" }, state),
    ).resolves.toEqual([]);
  });
});
