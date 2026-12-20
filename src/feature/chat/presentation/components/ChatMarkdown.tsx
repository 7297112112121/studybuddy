"use client";

/**
 * assistant 气泡 markdown 渲染（纯展示）：启用 GFM 后元素映射收敛气泡内
 * 小字号文本的排版（表格、代码块、扩展语法）；用户气泡为纯文本，不经本件。
 */
import { Children, isValidElement, type ReactNode } from "react";

import Markdown, { type Components } from "react-markdown";

import remarkGfm from "remark-gfm";

type ChatMarkdownProps = {
  text: string;
};

const LANGUAGE_CLASS = /language-([\w-]+)/;

/** 代码块：从子 code 的语言类名提取标签；无语言名时不渲染标签。 */
function CodeBlock({ children }: { children?: ReactNode }) {
  const firstChild = Children.toArray(children)[0];
  const className = isValidElement<{ className?: string }>(firstChild)
    ? firstChild.props.className
    : undefined;
  const language = LANGUAGE_CLASS.exec(className ?? "")?.[1];

  return (
    <pre className="my-2 overflow-x-auto rounded-lg bg-foreground/10 p-3 font-mono text-xs leading-5 [&_code]:rounded-none [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-[1em]">
      {language !== undefined && (
        <span className="mb-1 block font-mono text-[10px] font-semibold uppercase text-muted-foreground">
          {language}
        </span>
      )}
      {children}
    </pre>
  );
}

/** assistant 气泡 markdown 元素映射：气泡内小字号文本的轻量排版。 */
const markdownComponents: Components = {
  p: ({ children }) => <p className="my-2 first:mt-0 last:mb-0">{children}</p>,
  ul: ({ children }) => (
    <ul className="my-2 list-disc pl-5 last:mb-0">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="my-2 list-decimal pl-5 last:mb-0">{children}</ol>
  ),
  li: ({ children }) => <li className="my-1 leading-6">{children}</li>,
  strong: ({ children }) => (
    <strong className="font-semibold">{children}</strong>
  ),
  em: ({ children }) => <em className="italic">{children}</em>,
  del: ({ children }) => <del className="line-through">{children}</del>,
  h1: ({ children }) => (
    <h1 className="my-2 text-base font-semibold first:mt-0">{children}</h1>
  ),
  h2: ({ children }) => (
    <h2 className="my-2 text-base font-semibold first:mt-0">{children}</h2>
  ),
  h3: ({ children }) => (
    <h3 className="my-2 text-sm font-semibold first:mt-0">{children}</h3>
  ),
  code: ({ children }) => (
    <code className="rounded bg-foreground/10 px-1 py-0.5 font-mono text-[0.85em]">
      {children}
    </code>
  ),
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  a: ({ children, href }) => (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="text-primary underline underline-offset-2"
    >
      {children}
    </a>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-2 border-l-2 border-border pl-3 text-muted-foreground">
      {children}
    </blockquote>
  ),
  table: ({ children }) => (
    <div className="my-2 max-w-full overflow-x-auto">
      <table className="min-w-full border-collapse text-left text-xs">
        {children}
      </table>
    </div>
  ),
  thead: ({ children }) => (
    <thead className="bg-foreground/5">{children}</thead>
  ),
  tbody: ({ children }) => <tbody>{children}</tbody>,
  tr: ({ children }) => <tr>{children}</tr>,
  th: ({ children }) => (
    <th className="border border-border px-2 py-1 font-semibold">{children}</th>
  ),
  td: ({ children }) => (
    <td className="border border-border px-2 py-1 align-top">{children}</td>
  ),
  input: ({ checked }) => (
    <input
      type="checkbox"
      checked={checked}
      disabled
      readOnly
      className="mr-1 align-middle accent-primary"
    />
  ),
};

export default function ChatMarkdown({ text }: ChatMarkdownProps) {
  return (
    <Markdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
      {text}
    </Markdown>
  );
}
