/**
 * 内容树派生纯函数(ITEM-5 M-05,D-01):entries 的 dir 实际值按 "/"
 * 分段派生多级目录树,目录节点内条目按名称稳定排序;树是纯前端派生,
 * 服务端不感知树形。
 */
import type { EntryView } from "../validation";

export type ContentDirNode = {
  type: "dir";
  /** 目录段(单段,如 "docs") */
  segment: string;
  children: ContentTreeNode[];
};

export type ContentEntryNode = {
  type: "entry";
  entry: EntryView;
};

export type ContentTreeNode = ContentDirNode | ContentEntryNode;

/**
 * 按 entries 派生目录树:同前缀目录段归并为同级节点,条目为叶子;
 * 同层目录段与条目名按字典序稳定排序(建议,待确认:排序取字典序)。
 */
export function buildContentTree(entries: EntryView[]): ContentDirNode[] {
  const root: ContentDirNode = { type: "dir", segment: "", children: [] };
  for (const entry of entries) {
    const segments = entry.dir.split("/").filter((s) => s.length > 0);
    let node = root;
    for (const segment of segments) {
      let child = node.children.find(
        (current): current is ContentDirNode =>
          current.type === "dir" && current.segment === segment,
      );
      if (!child) {
        child = { type: "dir", segment, children: [] };
        node.children.push(child);
      }
      node = child;
    }
    node.children.push({ type: "entry", entry });
  }
  sortTree(root);
  // 根的子节点全部为目录节点(条目恒挂在至少一层目录下)。
  return root.children as ContentDirNode[];
}

/** 同层排序:目录段先于条目,各自内部按字典序(localeCompare)稳定排序。 */
function sortTree(node: ContentDirNode): void {
  node.children.sort((a, b) => {
    if (a.type !== b.type) {
      return a.type === "dir" ? -1 : 1;
    }
    return nodeKey(a).localeCompare(nodeKey(b), "zh", { numeric: true });
  });
  for (const child of node.children) {
    if (child.type === "dir") {
      sortTree(child);
    }
  }
}

function nodeKey(node: ContentTreeNode): string {
  return node.type === "dir" ? node.segment : node.entry.name;
}
