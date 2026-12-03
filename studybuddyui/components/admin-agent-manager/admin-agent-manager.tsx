import { useState } from "react";

/**
 * 管理端 Agent 管理面板(主从双栏):主栏=创建按钮 + agent 列表(新建
 * 置顶),从栏=名称与系统提示词就地编辑,修改后并排双栏差异对比(左修改
 * 前红底、右修改后绿底)。草稿自包含,不接入任何业务接口。
 */

type AgentItem = {
  id: string;
  name: string;
  systemPrompt: string;
  createdAt: string;
  editable: boolean;
};

const SAMPLE_AGENTS: AgentItem[] = [
  {
    id: "a-1",
    name: "示例 agent 甲",
    systemPrompt: "你是学习陪伴伙伴。\n回答保持简洁。\n优先给可执行建议。",
    createdAt: "2026-12-01 10:00",
    editable: true,
  },
  {
    id: "a-2",
    name: "示例 agent 乙",
    systemPrompt: "你是日程助手。\n负责周计划排布。",
    createdAt: "2026-12-02 14:30",
    editable: true,
  },
  {
    id: "a-3",
    name: "示例 agent 丙",
    systemPrompt: "只读示例提示词。\n不可编辑。",
    createdAt: "2026-11-28 09:15",
    editable: false,
  },
];

const PLACEHOLDER_PROMPT = "输入系统提示词…";

type DiffRow = {
  before: string | null;
  after: string | null;
  changed: boolean;
};

/** 简版逐行对比:同位配对判变,尾部多余行单侧呈现;真实实现应换 LCS 类算法。 */
function diffLines(before: string, after: string): DiffRow[] {
  const left = before.split("\n");
  const right = after.split("\n");
  const rows: DiffRow[] = [];
  const size = Math.max(left.length, right.length);
  for (let i = 0; i < size; i += 1) {
    const l = i < left.length ? left[i] : null;
    const r = i < right.length ? right[i] : null;
    rows.push({ before: l, after: r, changed: l !== r });
  }
  return rows;
}

function AgentBadge({ editable }: { editable: boolean }) {
  return (
    <span
      className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
        editable
          ? "bg-teal-400/15 text-teal-300"
          : "bg-white/10 text-white/50"
      }`}
    >
      {editable ? "可编辑" : "只读"}
    </span>
  );
}

function SaveBar({
  error,
  onDiscard,
}: {
  error?: string;
  onDiscard: () => void;
}) {
  return (
    <div className="flex flex-col gap-2 px-4 pb-4">
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-[#F53F3F]/60 bg-[#F53F3F]/10 px-3 py-2 text-xs text-[#FF7D80]">
          <span aria-hidden>⚠</span>
          <span>保存失败,请稍后重试</span>
        </div>
      )}
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="h-9 rounded-lg bg-teal-400 px-4 text-sm font-medium text-[#062B28] transition-colors hover:bg-teal-300 active:scale-95"
        >
          保存
        </button>
        <button
          type="button"
          onClick={onDiscard}
          className="h-9 rounded-lg border border-white/20 px-4 text-sm text-white/70 transition-colors hover:bg-white/5 active:scale-95"
        >
          放弃
        </button>
      </div>
    </div>
  );
}

function DiffView({ before, after }: { before: string; after: string }) {
  const rows = diffLines(before, after);
  return (
    <div>
      <div className="mb-1 grid grid-cols-2 gap-2 text-[11px] text-white/40">
        <span>修改前</span>
        <span>修改后</span>
      </div>
      <div className="h-64 overflow-y-auto rounded-lg border border-white/10 bg-black/20">
        <div className="grid grid-cols-2 gap-2 p-2 font-mono text-xs leading-5">
          <div className="flex flex-col gap-0.5">
            {rows.map((row, i) => (
              <div
                key={`l-${i}`}
                className={`rounded px-2 whitespace-pre-wrap ${
                  row.changed && row.before !== null
                    ? "bg-[#F53F3F]/15 text-[#FF9E9E]"
                    : "text-white/60"
                }`}
              >
                {row.before ?? ""}
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-0.5">
            {rows.map((row, i) => (
              <div
                key={`r-${i}`}
                className={`rounded px-2 whitespace-pre-wrap ${
                  row.changed && row.after !== null
                    ? "bg-[#00B42A]/15 text-[#7EE2A8]"
                    : "text-white/60"
                }`}
              >
                {row.after ?? ""}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function ManagerPanel({
  agents,
  selectedId,
  onSelect,
  onCreate,
  draftName,
  draftPrompt,
  onNameChange,
  onPromptChange,
  onDiscard,
  saveError,
}: {
  agents: AgentItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onCreate: () => void;
  draftName: string;
  draftPrompt: string;
  onNameChange: (value: string) => void;
  onPromptChange: (value: string) => void;
  onDiscard: () => void;
  saveError?: string;
}) {
  const selected = agents.find((agent) => agent.id === selectedId) ?? null;
  const modified = selected != null && draftPrompt !== selected.systemPrompt;
  const empty = agents.length === 0;

  return (
    <div className="flex h-full w-full overflow-hidden rounded-xl border border-white/10 bg-[#16181F] text-left text-white">
      <aside className="flex w-[280px] shrink-0 flex-col border-r border-white/10">
        <div className="p-4">
          <button
            type="button"
            onClick={onCreate}
            className="h-10 w-full rounded-lg bg-teal-400 text-sm font-medium text-[#062B28] transition-colors hover:bg-teal-300 active:scale-95"
          >
            + 新建 Agent
          </button>
        </div>
        <div className="flex-1 overflow-y-auto pb-2">
          {empty ? (
            <p className="px-4 py-8 text-center text-xs text-white/40">
              暂无 Agent
            </p>
          ) : (
            agents.map((agent) => (
              <button
                key={agent.id}
                type="button"
                onClick={() => onSelect(agent.id)}
                className={`flex w-full flex-col gap-1 border-l-2 px-4 py-2.5 text-left transition-colors ${
                  agent.id === selectedId
                    ? "border-teal-400 bg-teal-400/10"
                    : "border-transparent hover:bg-white/5 active:bg-white/10"
                }`}
              >
                <span className="flex items-center gap-2 text-sm font-medium">
                  <span className="truncate">{agent.name}</span>
                  <AgentBadge editable={agent.editable} />
                </span>
                <span className="text-[11px] text-white/40">
                  创建于 {agent.createdAt}
                </span>
              </button>
            ))
          )}
        </div>
      </aside>
      <section className="flex min-w-0 flex-1 flex-col">
        {selected == null ? (
          <div className="flex flex-1 items-center justify-center text-sm text-white/40">
            从左侧选择一个 Agent,或新建一个
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-1.5 p-4 pb-2">
              <label className="text-xs text-white/50" htmlFor="agent-name">
                名称
              </label>
              {selected.editable ? (
                <input
                  id="agent-name"
                  value={draftName}
                  onChange={(event) => onNameChange(event.currentTarget.value)}
                  className="h-10 rounded-lg border border-white/15 bg-black/20 px-3 text-sm outline-none transition-colors placeholder:text-white/30 focus:border-teal-400"
                />
              ) : (
                <p className="flex h-10 items-center text-sm text-white/80">
                  {selected.name}
                </p>
              )}
            </div>
            <div className="flex min-h-0 flex-1 flex-col gap-1.5 px-4">
              <label className="text-xs text-white/50" htmlFor="agent-prompt">
                系统提示词
              </label>
              {modified ? (
                <DiffView before={selected.systemPrompt} after={draftPrompt} />
              ) : selected.editable ? (
                <textarea
                  id="agent-prompt"
                  value={draftPrompt}
                  placeholder={PLACEHOLDER_PROMPT}
                  onChange={(event) =>
                    onPromptChange(event.currentTarget.value)
                  }
                  className="min-h-0 flex-1 resize-none rounded-lg border border-white/15 bg-black/20 p-3 font-mono text-xs leading-5 outline-none transition-colors placeholder:text-white/30 focus:border-teal-400"
                />
              ) : (
                <textarea
                  id="agent-prompt"
                  value={draftPrompt}
                  disabled
                  className="min-h-0 flex-1 cursor-not-allowed resize-none rounded-lg border border-white/15 bg-black/20 p-3 font-mono text-xs leading-5 opacity-40"
                />
              )}
            </div>
            {selected.editable && (
              <div className="pt-4">
                <SaveBar error={saveError} onDiscard={onDiscard} />
              </div>
            )}
            {!selected.editable && <div className="pb-4" />}
          </>
        )}
      </section>
    </div>
  );
}

function StatusFrame({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="text-xs font-medium text-[#1A1A2E]/70">
        {title}
      </figcaption>
      <div className="h-[420px] w-[760px] overflow-hidden">{children}</div>
    </figure>
  );
}

export default function AdminAgentManager() {
  const [agents, setAgents] = useState<AgentItem[]>(SAMPLE_AGENTS);
  const [selectedId, setSelectedId] = useState<string | null>("a-1");
  const [draftName, setDraftName] = useState(SAMPLE_AGENTS[0].name);
  const [draftPrompt, setDraftPrompt] = useState(
    SAMPLE_AGENTS[0].systemPrompt,
  );
  const [nextId, setNextId] = useState(1);

  const select = (id: string) => {
    const agent = agents.find((item) => item.id === id);
    if (!agent) return;
    setSelectedId(id);
    setDraftName(agent.name);
    setDraftPrompt(agent.systemPrompt);
  };

  const create = () => {
    const id = `new-${nextId}`;
    setNextId((n) => n + 1);
    const item: AgentItem = {
      id,
      name: "新建 Agent",
      systemPrompt: "",
      createdAt: "刚刚",
      editable: true,
    };
    setAgents((list) => [item, ...list]);
    setSelectedId(id);
    setDraftName(item.name);
    setDraftPrompt("");
  };

  const discard = () => select(selectedId ?? "");

  return (
    <div className="flex flex-col items-start gap-10 p-6">
      <figure className="flex flex-col gap-2">
        <figcaption className="text-xs font-medium text-[#1A1A2E]/70">
          交互演示(点列表切换 / 新建置顶 / 改提示词看双栏对比)
        </figcaption>
        <div className="h-[560px] w-[960px]">
          <ManagerPanel
            agents={agents}
            selectedId={selectedId}
            onSelect={select}
            onCreate={create}
            draftName={draftName}
            draftPrompt={draftPrompt}
            onNameChange={setDraftName}
            onPromptChange={setDraftPrompt}
            onDiscard={discard}
          />
        </div>
      </figure>

      <StatusFrame title="加载态(骨架)">
        <div className="flex h-full w-full overflow-hidden rounded-xl border border-white/10 bg-[#16181F] text-white">
          <aside className="flex w-[280px] shrink-0 flex-col gap-3 border-r border-white/10 p-4">
            <div className="h-10 animate-pulse rounded-lg bg-white/10" />
            <div className="h-12 animate-pulse rounded-lg bg-white/10" />
            <div className="h-12 animate-pulse rounded-lg bg-white/10" />
            <div className="h-12 animate-pulse rounded-lg bg-white/10" />
          </aside>
          <section className="flex flex-1 flex-col gap-3 p-4">
            <div className="h-4 w-16 animate-pulse rounded bg-white/10" />
            <div className="h-10 animate-pulse rounded-lg bg-white/10" />
            <div className="h-4 w-20 animate-pulse rounded bg-white/10" />
            <div className="min-h-0 flex-1 animate-pulse rounded-lg bg-white/10" />
          </section>
        </div>
      </StatusFrame>

      <StatusFrame title="空态(无 agent)">
        <div className="flex h-full w-full overflow-hidden rounded-xl border border-white/10 bg-[#16181F] text-white">
          <aside className="flex w-[280px] shrink-0 flex-col border-r border-white/10">
            <div className="p-4">
              <button
                type="button"
                className="h-10 w-full rounded-lg bg-teal-400 text-sm font-medium text-[#062B28]"
              >
                + 新建 Agent
              </button>
            </div>
            <p className="px-4 py-8 text-center text-xs text-white/40">
              暂无 Agent
            </p>
          </aside>
          <section className="flex flex-1 items-center justify-center text-sm text-white/40">
            从左侧选择一个 Agent,或新建一个
          </section>
        </div>
      </StatusFrame>

      <StatusFrame title="只读 agent(禁用编辑)">
        <ManagerPanel
          agents={[SAMPLE_AGENTS[2]]}
          selectedId="a-3"
          onSelect={() => {}}
          onCreate={() => {}}
          draftName={SAMPLE_AGENTS[2].name}
          draftPrompt={SAMPLE_AGENTS[2].systemPrompt}
          onNameChange={() => {}}
          onPromptChange={() => {}}
          onDiscard={() => {}}
        />
      </StatusFrame>

      <StatusFrame title="保存失败(错误提示)">
        <ManagerPanel
          agents={[SAMPLE_AGENTS[0]]}
          selectedId="a-1"
          onSelect={() => {}}
          onCreate={() => {}}
          draftName={SAMPLE_AGENTS[0].name}
          draftPrompt="你是学习陪伴伙伴。\n改过的提示词行。"
          onNameChange={() => {}}
          onPromptChange={() => {}}
          onDiscard={() => {}}
          saveError="save-failed"
        />
      </StatusFrame>
    </div>
  );
}
