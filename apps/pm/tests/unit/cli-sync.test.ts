/**
 * CLI 纯逻辑单测(ITEM-3;AC-1/2/3/5 的 CLI 侧判定与引导)。
 * 被测载体 apps/pm/cli/*.mjs(零依赖 node 原生,tsconfig allowJs 直导)。
 */
import { mkdtempSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { describe, expect, it, vi } from "vitest";

import { loadConfig } from "../../cli/config.mjs";
import { missingConfigGuide } from "../../cli/guide.mjs";
import { commit, selectChangedFiles } from "../../cli/sync-commit.mjs";
import { decideAction } from "../../cli/sync-pull.mjs";
import { fingerprint, loadState } from "../../cli/state.mjs";
import { link } from "../../cli/link.mjs";

describe("CLI 配置与引导(BR-03/AC-5)", () => {
  it("配置缺失返回 null 而不抛(引导归 guide)", async () => {
    // 环境隔离:本机真实配置(验收走查会写入)临时移开,断言语义不变
    const { access, rename } = await import("node:fs/promises");
    const { homedir } = await import("node:os");
    const realConfig = join(homedir(), ".studybuddy", ".pm", "config.json");
    const exists = await access(realConfig).then(
      () => true,
      () => false,
    );
    let moved: string | null = null;
    if (exists) {
      moved = `${realConfig}.test-bak`;
      await rename(realConfig, moved);
    }
    try {
      await expect(loadConfig()).resolves.toBeNull();
    } finally {
      if (moved) {
        await rename(moved, realConfig);
      }
    }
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

describe("提交同条目版本戳(BR-01,同轮自冲突修复)", () => {
  it("同一 package 条目两文件同轮提交双双成功", async () => {
    const root = mkdtempSync(join(tmpdir(), "pm-commit-"));
    await mkdir(join(root, ".pm"), { recursive: true });
    await writeFile(
      join(root, ".pm", "state.json"),
      JSON.stringify({
        files: {
          ".agents/skills/demo/SKILL.md": {
            hash: await fingerprint("旧a"),
            dir: ".agents/skills",
            name: "demo",
            path: "SKILL.md",
            version: 1,
          },
          ".agents/skills/demo/ref.md": {
            hash: await fingerprint("旧b"),
            dir: ".agents/skills",
            name: "demo",
            path: "ref.md",
            version: 1,
          },
        },
      }),
      "utf8",
    );
    await mkdir(join(root, ".agents", "skills", "demo"), { recursive: true });
    await writeFile(
      join(root, ".agents", "skills", "demo", "SKILL.md"),
      "新a",
      "utf8",
    );
    await writeFile(
      join(root, ".agents", "skills", "demo", "ref.md"),
      "新b",
      "utf8",
    );
    // 服务桩:条目级版本戳(BR-01),版本不符拒绝——模拟真实服务端
    let entryVersion = 1;
    vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
      const body = JSON.parse(init.body) as { version: number };
      if (body.version !== entryVersion) {
        return {
          json: async () => ({ ok: false, error: "CONCURRENT_CONFLICT" }),
        };
      }
      entryVersion += 1;
      return {
        json: async () => ({ ok: true, data: { version: entryVersion } }),
      };
    });
    try {
      const result = await commit({
        serverUrl: "http://stub",
        token: "t",
        repoRoot: root,
      });
      expect(result.failed).toEqual([]);
      expect(result.committed).toHaveLength(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("工作树软链(S-16~S-17,BR-08/C-05)", () => {
  const mk = (root: string, rel: string, content = "x") =>
    mkdir(dirname(join(root, rel)), { recursive: true }).then(() =>
      writeFile(join(root, rel), content, "utf8"),
    );

  it("主树无投影→拒绝并引导先 pull(S-17)", async () => {
    const mainRoot = mkdtempSync(join(tmpdir(), "pm-main-"));
    const worktreeRoot = mkdtempSync(join(tmpdir(), "pm-wt-"));
    await expect(link({ mainRoot, worktreeRoot })).rejects.toThrow(/pull/);
  });

  it("目标为纯壳(嵌套子目录+.gitkeep)→替换为链(壳化工作树常态)", async () => {
    const mainRoot = mkdtempSync(join(tmpdir(), "pm-main-"));
    const worktreeRoot = mkdtempSync(join(tmpdir(), "pm-wt-"));
    await mk(
      mainRoot,
      join(".pm", "state.json"),
      '{"files":{"docs/a.md":{"hash":"h","dir":"docs","name":"a","path":"content.md","version":1}}}',
    );
    await mk(mainRoot, join("docs", "a.md"), "投影正文");
    await mk(worktreeRoot, join("docs", "adr", ".gitkeep"));
    await mk(worktreeRoot, join("docs", "other", ".gitkeep"));
    await mk(worktreeRoot, join(".agents", "rules", ".gitkeep"));
    const result = await link({ mainRoot, worktreeRoot });
    expect(result.linked).toEqual(["docs", ".agents"]);
  });

  it("目标含壳外真实内容(嵌套深处)→拒绝覆盖", async () => {
    const mainRoot = mkdtempSync(join(tmpdir(), "pm-main-"));
    const worktreeRoot = mkdtempSync(join(tmpdir(), "pm-wt-"));
    await mk(
      mainRoot,
      join(".pm", "state.json"),
      '{"files":{"docs/a.md":{"hash":"h","dir":"docs","name":"a","path":"content.md","version":1}}}',
    );
    await mk(worktreeRoot, join("docs", "other", "real.md"));
    await expect(link({ mainRoot, worktreeRoot })).rejects.toThrow(
      /壳标记之外/,
    );
  });

  it("目标含壳标记之外的内容→拒绝覆盖", async () => {
    const mainRoot = mkdtempSync(join(tmpdir(), "pm-main-"));
    const worktreeRoot = mkdtempSync(join(tmpdir(), "pm-wt-"));
    await mk(
      mainRoot,
      join(".pm", "state.json"),
      '{"files":{"docs/a.md":{"hash":"h","dir":"docs","name":"a","path":"content.md","version":1}}}',
    );
    await mk(worktreeRoot, join("docs", "real.md"));
    await expect(link({ mainRoot, worktreeRoot })).rejects.toThrow(
      /壳标记之外/,
    );
  });

  it("干净目标→docs 与 .agents 建链且可读(S-16)", async () => {
    const mainRoot = mkdtempSync(join(tmpdir(), "pm-main-"));
    const worktreeRoot = mkdtempSync(join(tmpdir(), "pm-wt-"));
    await mk(
      mainRoot,
      join(".pm", "state.json"),
      '{"files":{"docs/a.md":{"hash":"h","dir":"docs","name":"a","path":"content.md","version":1}}}',
    );
    await mk(mainRoot, join("docs", "a.md"), "投影正文");
    const result = await link({ mainRoot, worktreeRoot });
    expect(result.linked).toEqual(["docs", ".agents"]);
    await expect(
      readFile(join(worktreeRoot, "docs", "a.md"), "utf8"),
    ).resolves.toBe("投影正文");
  });
});
