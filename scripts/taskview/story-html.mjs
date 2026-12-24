// 故事 markdown 转 HTML:去除 frontmatter,GFM 表格/列表/加粗结构化呈现。
// register.mjs(登记正文)与 mirror-stories.mjs(镜像补建)共用。

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export function storyToHtml(raw) {
  const body = String(raw)
    .replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n?/, "")
    .trim();
  if (!body) return "";
  return renderToStaticMarkup(
    React.createElement(ReactMarkdown, { remarkPlugins: [remarkGfm] }, body),
  ).trim();
}
