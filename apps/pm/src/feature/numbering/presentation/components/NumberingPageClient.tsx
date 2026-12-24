"use client";

/**
 * 编号管理页客户端组合层:订阅 store + 纯展示与写编排。
 * 类型列表含内置(AC-1)、新增自定义类型(BR-03)、取号(BR-04/AC-3)、
 * 基线录入(BR-06/AC-6)、软删确认(BR-05)、占用列表(AC-4)。
 */
import { useEffect, useState } from "react";

import {
  requestBaselineUpdate,
  requestIssueNumber,
  requestNumberingTypeCreate,
  requestNumberingTypeDelete,
} from "../../requests";
import { NUMBERING_ERROR } from "../../error";
import { TYPE_KEY_RE, type NumberingTypeView } from "../../validation";
import { useNumberingStore } from "../store";

/** 域错误码折算中文提示;未识别码原样透出(如 UNAUTHORIZED)。 */
const ERROR_TEXT: Record<string, string> = {
  [NUMBERING_ERROR.TYPE_KEY_TAKEN]: "该前缀已被占用(含已删除类型),换一个",
  [NUMBERING_ERROR.BASELINE_SHRINK]: "基线只增不减,新值不能小于当前值",
  [NUMBERING_ERROR.ISSUE_CONFLICT]: "取号冲突,请重试",
};

function failureMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return ERROR_TEXT[message] ?? message;
}

export function NumberingPageClient() {
  const types = useNumberingStore((state) => state.types);
  const issued = useNumberingStore((state) => state.issued);
  const selectedTypeId = useNumberingStore((state) => state.selectedTypeId);
  const loading = useNumberingStore((state) => state.loading);
  const errorMessage = useNumberingStore((state) => state.errorMessage);
  const loadTypes = useNumberingStore((state) => state.loadTypes);
  const selectType = useNumberingStore((state) => state.selectType);
  const clearError = useNumberingStore((state) => state.clearError);

  const [notice, setNotice] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [newKey, setNewKey] = useState("");
  const [baselineDraft, setBaselineDraft] = useState<Record<string, string>>(
    {},
  );

  useEffect(() => {
    void loadTypes();
  }, [loadTypes]);

  async function handleCreate(): Promise<void> {
    setNotice(null);
    if (!TYPE_KEY_RE.test(newKey)) {
      setNotice("前缀须为大写字母 2-10 个");
      return;
    }
    try {
      await requestNumberingTypeCreate({ typeKey: newKey });
      setCreating(false);
      setNewKey("");
      await loadTypes();
    } catch (error) {
      setNotice(failureMessage(error));
    }
  }

  async function handleIssue(type: NumberingTypeView): Promise<void> {
    setNotice(null);
    try {
      const result = await requestIssueNumber(type.id);
      setNotice(`已取号 ${type.typeKey}-${result.number}`);
      await loadTypes();
    } catch (error) {
      setNotice(failureMessage(error));
    }
  }

  async function handleDelete(type: NumberingTypeView): Promise<void> {
    setNotice(null);
    if (
      !window.confirm(
        `确认删除类型「${type.typeKey}」?已发编号记录保留,类型不再可用。`,
      )
    ) {
      return;
    }
    try {
      await requestNumberingTypeDelete(type.id);
      await loadTypes();
    } catch (error) {
      setNotice(failureMessage(error));
    }
  }

  async function handleBaseline(type: NumberingTypeView): Promise<void> {
    setNotice(null);
    const raw = baselineDraft[type.id];
    if (raw === undefined || raw === "") {
      setNotice("请填写基线数值");
      return;
    }
    try {
      await requestBaselineUpdate(type.id, { baselineMax: Number(raw) });
      await loadTypes();
    } catch (error) {
      setNotice(failureMessage(error));
    }
  }

  const selected = types.find((t) => t.id === selectedTypeId) ?? null;

  return (
    <main>
      <h1>编号管理</h1>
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
        <button type="button" onClick={() => setCreating(!creating)}>
          新增类型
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
            前缀(大写字母 2-10)
            <input value={newKey} onChange={(e) => setNewKey(e.target.value)} />
          </label>
          <button type="submit">创建</button>
          <button type="button" onClick={() => setCreating(false)}>
            取消
          </button>
        </form>
      ) : null}
      {loading ? <p>加载中…</p> : null}
      <section>
        <h2>编号类型</h2>
        <ul>
          {types.map((type) => (
            <li key={type.id}>
              <button type="button" onClick={() => void selectType(type.id)}>
                {type.typeKey}
              </button>
              {type.isBuiltin ? <span>内置</span> : null}
              <span>{` 基线 ${type.baselineMax}`}</span>
              <span>{` 已发 ${type.issuedCount}`}</span>
              <button type="button" onClick={() => void handleIssue(type)}>
                取号
              </button>
              <label>
                基线
                <input
                  value={baselineDraft[type.id] ?? ""}
                  onChange={(e) =>
                    setBaselineDraft({
                      ...baselineDraft,
                      [type.id]: e.target.value,
                    })
                  }
                />
              </label>
              <button type="button" onClick={() => void handleBaseline(type)}>
                保存基线
              </button>
              <button type="button" onClick={() => void handleDelete(type)}>
                删除
              </button>
            </li>
          ))}
        </ul>
      </section>
      {selected ? (
        <section>
          <h2>{`${selected.typeKey} 占用列表`}</h2>
          <ul>
            {issued.map((item) => (
              <li key={item.id}>
                <span>{`${selected.typeKey}-${item.number}`}</span>
                <span>{` ${item.issuedAt} 已占用`}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p>点击类型前缀查看占用列表</p>
      )}
    </main>
  );
}
