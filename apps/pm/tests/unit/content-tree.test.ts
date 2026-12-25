/**
 * 内容文件树派生纯函数单测(ITEM-5 S-1,AC-3,D-01):列表数据前端
 * 建树,目录段为内部节点、条目为叶子,段字典序排序;零桩纯函数。
 */
import { describe, expect, it } from "vitest";

import {
  buildContentTree,
  type ContentDirNode,
  type ContentTreeNode,
} from "@/feature/content/presentation/tree";
import type { EntryView } from "@/feature/content/validation";

function asDir(node: ContentTreeNode): ContentDirNode {
  if (node.type !== "dir") {
    throw new Error("expected dir node");
  }
  return node;
}

function entry(partial: Partial<EntryView> & { id: string }): EntryView {
  return {
    dir: "docs/adr",
    name: partial.id,
    type: "doc",
    status: "active",
    version: 1,
    fileCount: 1,
    updatedAt: "2026-12-24T00:00:00.000Z",
    ...partial,
  };
}

describe("buildContentTree", () => {
  it("S-1 目录段聚为内部节点,条目为叶子,首段字典序", () => {
    const e1 = entry({ id: "e1", dir: "docs/adr", name: "ADR-0055" });
    const e2 = entry({ id: "e2", dir: "docs/aa", name: "笔记" });
    const e3 = entry({ id: "e3", dir: ".agents/skills", name: "SKILL-1" });
    const tree = buildContentTree([e1, e2, e3]);
    expect(tree.map((node) => asDir(node).segment)).toEqual([
      ".agents",
      "docs",
    ]);
    const docs = asDir(tree[1]);
    expect(docs.children.map((child) => asDir(child).segment)).toEqual([
      "aa",
      "adr",
    ]);
    const adr = asDir(docs.children[1]);
    expect(adr.children).toEqual([{ type: "entry", entry: e1 }]);
  });

  it("S-1b 深层目录逐段下沉,同段共享节点", () => {
    const e1 = entry({ id: "e1", dir: "docs/aa/sub", name: "甲" });
    const e2 = entry({ id: "e2", dir: "docs/aa/sub", name: "乙" });
    const e3 = entry({ id: "e3", dir: "docs/aa", name: "丙" });
    const tree = buildContentTree([e1, e2, e3]);
    const docs = asDir(tree[0]);
    const aa = asDir(docs.children[0]);
    // 修正(开发者确认 2026-12-26):原断言将全部子节点过 asDir,
    // 与自设数据矛盾(丙为 docs/aa 直属条目);改为目录子节点与
    // 直属条目分别断言,原意图(深层逐段下沉+同段共享)不变。
    expect(
      aa.children
        .filter((child): child is ContentDirNode => child.type === "dir")
        .map((child) => child.segment),
    ).toEqual(["sub"]);
    expect(
      aa.children.find((child) => child.type === "entry")?.entry.name,
    ).toBe("丙");
    const sub = asDir(aa.children[0]);
    expect(
      sub.children.map((leaf) =>
        leaf.type === "entry" ? leaf.entry.name : "",
      ),
    ).toEqual(["甲", "乙"]);
  });

  it("S-1c 空列表返回空树", () => {
    expect(buildContentTree([])).toEqual([]);
  });
});
