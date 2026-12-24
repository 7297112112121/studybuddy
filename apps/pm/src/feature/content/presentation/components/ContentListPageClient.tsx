"use client";

/**
 * 列表页客户端组合层:订阅 store + 纯展示与写编排。
 * 目录分组(AC-1)、导出(AC-4)、删除确认(BR-02)、新建(AC-2 入口)。
 */
import { useEffect, useState } from "react";

import { useContentStore } from "../store";
import {
  requestEntryCreate,
  requestEntryDelete,
  requestExport,
} from "../../requests";
import { CliTokenSection } from "./CliTokenSection";
import { ENTRY_DIRS, type EntryDir } from "../../validation";

function failureMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function ContentListPageClient() {
  const entries = useContentStore((state) => state.entries);
  const loading = useContentStore((state) => state.loading);
  const errorMessage = useContentStore((state) => state.errorMessage);
  const loadEntries = useContentStore((state) => state.loadEntries);
  const clearError = useContentStore((state) => state.clearError);

  const [notice, setNotice] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [newDir, setNewDir] = useState<EntryDir>("docs/adr");
  const [newName, setNewName] = useState("");
  const [newContent, setNewContent] = useState("");

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  async function handleExport(): Promise<void> {
    setNotice(null);
    try {
      const result = await requestExport();
      setNotice(`已导出 ${result.count} 条(${result.exportedAt})`);
    } catch (error) {
      setNotice(failureMessage(error));
    }
  }

  async function handleDelete(id: string, name: string): Promise<void> {
    setNotice(null);
    if (!window.confirm(`确认删除「${name}」?删除后列表与导出不再包含。`)) {
      return;
    }
    try {
      await requestEntryDelete(id);
      await loadEntries();
    } catch (error) {
      setNotice(failureMessage(error));
    }
  }

  async function handleCreate(): Promise<void> {
    setNotice(null);
    try {
      await requestEntryCreate({
        dir: newDir,
        name: newName,
        type: "doc",
        content: newContent,
      });
      setCreating(false);
      setNewName("");
      setNewContent("");
      await loadEntries();
    } catch (error) {
      setNotice(failureMessage(error));
    }
  }

  return (
    <main>
      <h1>内容纳管</h1>
      {notice ? <p role="status">{notice}</p> : null}
      {errorMessage ? (
        <p role="alert">
          {errorMessage}{" "}
          <button type="button" onClick={clearError}>
            关闭
          </button>
        </p>
      ) : null}
      <p>
        <button type="button" onClick={() => void handleExport()}>
          导出
        </button>
        <button type="button" onClick={() => setCreating(!creating)}>
          新建
        </button>
      </p>
      {creating ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleCreate();
          }}
        >
          <label>
            目录
            <select
              value={newDir}
              onChange={(e) => setNewDir(e.target.value as EntryDir)}
            >
              {ENTRY_DIRS.map((dir) => (
                <option key={dir} value={dir}>
                  {dir}
                </option>
              ))}
            </select>
          </label>
          <label>
            名称
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
          </label>
          <label>
            初始正文
            <textarea
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
            />
          </label>
          <button type="submit">创建</button>
          <button type="button" onClick={() => setCreating(false)}>
            取消
          </button>
        </form>
      ) : null}
      {loading ? <p>加载中…</p> : null}
      <CliTokenSection />
      {ENTRY_DIRS.map((dir) => {
        const group = entries.filter((item) => item.dir === dir);
        if (group.length === 0) {
          return null;
        }
        return (
          <section key={dir}>
            <h2>{dir}</h2>
            <ul>
              {group.map((item) => (
                <li key={item.id}>
                  <a href={`/entries/${item.id}`}>{item.name}</a>
                  <span>{` v${item.version}`}</span>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item.id, item.name)}
                  >
                    删除
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </main>
  );
}
