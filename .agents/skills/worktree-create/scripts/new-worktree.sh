#!/usr/bin/env bash
# worktree 一站式创建:分支/目录/Next 与 agent-service 端口/PG 与框架库库名/Redis db 索引/.env 五项分配。
# 端口逻辑:自建端口池(Next 3100-3109,agent-service 8100-8109)→ 剔除记录文件中已被
# 其他工作树登记的端口 → netstat 实测本机占用再剔除 → 取首个空闲;全占用报「端口列表耗尽」。
# 用法(仅主树可调用,其他树调用报错退出;分支名须以对应类型 ID 开头,编号经 replay.mjs next-id <TYPE> 分配):
#   bash .agents/skills/worktree-create/scripts/new-worktree.sh AXY-33 calendar-export   → feat/AXY-33-calendar-export
#   bash .agents/skills/worktree-create/scripts/new-worktree.sh docs:DOC-1-foo           → docs/DOC-1-foo(纯文档树,不分端口/库)
#   bash .agents/skills/worktree-create/scripts/new-worktree.sh chore:CHORE-1-foo        → chore/CHORE-1-foo(分配端口/库)
#   bash .agents/skills/worktree-create/scripts/new-worktree.sh skill:SKILL-1-foo        → skill/SKILL-1-foo(分配端口/库)
#   bash .agents/skills/worktree-create/scripts/new-worktree.sh ci:CI-1-foo              → ci/CI-1-foo(分配端口/库)
#   bash .agents/skills/worktree-create/scripts/new-worktree.sh ui:UI-1-foo              → ui/UI-1-foo(分配端口/库)
#   bash .agents/skills/worktree-create/scripts/new-worktree.sh fix:FIX-1-foo            → fix/FIX-1-foo(分配端口/库;需 bug_fix 裁决结论)
#   bash .agents/skills/worktree-create/scripts/new-worktree.sh refactor:REF-1-foo       → refactor/REF-1-foo(分配端口/库;需 code_refactor 裁决结论)
#   bash .agents/skills/worktree-create/scripts/new-worktree.sh perf:PERF-1-foo          → perf/PERF-1-foo(分配端口/库)
# 前缀白名单:chore/fix/refactor/perf/skill/ci/ui,其余前缀报错退出;dependabot 为机器人自动分支,不经本脚本建树。
# 各类型准入依据按研发流程纪律(.agents/rules/研发流程纪律.md)分支流程映射表核对。
# 末位可选参数 <基分支>:新分支的基分支,默认 master;非 master 基分支属特殊必要,须经开发者确认后传入。
# 前置:仅允许在主工作树执行;业务树需 compose.dev.yaml infra 已启动(pnpm dev:infra)。
set -euo pipefail

NEXT_PORT_POOL=(3100 3101 3102 3103 3104 3105 3106 3107 3108 3109)
AGENT_PORT_POOL=(8100 8101 8102 8103 8104 8105 8106 8107 8108 8109)
# 端口/库名分配记录(主目录本地产物,gitignore):工作树名 \t Next端口 \t agent端口 \t 库名编号 \t Redis db \t 基分支
RECORD_FILE=".worktree-ports"

die() { echo "错误:$1" >&2; exit 1; }

toplevel=$(git rev-parse --show-toplevel 2>/dev/null) || die "不在 git 仓库内"
cd "$toplevel"
common_dir=$(git rev-parse --git-common-dir 2>/dev/null) || die "不在 git 仓库内"
[[ "$common_dir" == ".git" ]] || die "请在主工作树(主目录)执行本脚本,端口/库名记录归主目录所有"

[[ $# -ge 1 ]] || die "用法:bash .agents/skills/worktree-create/scripts/new-worktree.sh AXY-N <slug> | docs:<slug> | chore:|fix:|refactor:|perf:|skill:|ci:|ui:<slug>"

if [[ "$1" == docs:* ]]; then
  [[ $# -le 2 ]] || die "参数过多:至多 <规格> <基分支>"
  slug="${1#docs:}"
  [[ -n "$slug" ]] || die "docs 分支名不得为空:docs:<slug>"
  branch="docs/$slug"
  wt_name="studybuddy-wt-docs-$slug"
  is_docs=1
  base_arg="${2:-}"
elif [[ "$1" == *:* ]]; then
  [[ $# -le 2 ]] || die "参数过多:至多 <规格> <基分支>"
  prefix="${1%%:*}"; name="${1#*:}"
  [[ "$prefix" =~ ^[a-z][a-z0-9-]*$ ]] || die "非法前缀:$prefix(限小写字母/数字/连字符)"
  [[ "$prefix" =~ ^(chore|fix|refactor|perf|skill|ci|ui)$ ]] || die "非法前缀:$prefix(白名单:chore/fix/refactor/perf/skill/ci/ui;dependabot 不经本脚本建树)"
  [[ -n "$name" ]] || die "分支名不得为空:<prefix>:<slug>"
  # 分支名须以对应类型 ID 开头(编号经 replay.mjs next-id 分配,TYPE-N 与类型一一对应)
  declare -A id_of=([docs]=DOC [chore]=CHORE [fix]=FIX [refactor]=REF [perf]=PERF [skill]=SKILL [ci]=CI [ui]=UI)
  [[ "$name" =~ ^${id_of[$prefix]}-[0-9]+(-[^[:space:]]+)?$ ]] \
    || die "分支名须以 ${id_of[$prefix]}-<编号>-<slug> 开头(编号经 node scripts/ai-state/replay.mjs next-id ${id_of[$prefix]} 分配):$name"
  branch="$prefix/$name"
  wt_name="studybuddy-wt-$prefix-$name"
  is_docs=0
  base_arg="${2:-}"
elif [[ $# -eq 2 || $# -eq 3 ]]; then
  axy="$1"; slug="$2"
  [[ "$axy" =~ ^AXY-[0-9]+$ ]] || die "故事任务标识须形如 AXY-N(编号来自故事池预登记):$axy"
  branch="feat/${axy}-${slug}"
  wt_name="studybuddy-wt-${axy}"
  is_docs=0
  base_arg="${3:-}"
else
  die "用法:bash .agents/skills/worktree-create/scripts/new-worktree.sh AXY-N <slug> | docs:<slug> | chore:|fix:|refactor:|perf:|skill:|ci:|ui:<slug>"
fi
# 基分支:默认 master;指定时须为已存在的本地/远程分支
base="master"
if [[ -n "${base_arg:-}" ]]; then
  git rev-parse --verify --quiet "$base_arg^{commit}" >/dev/null \
    || die "基分支不存在:$base_arg(本地分支名或 origin/<分支名> 均可)"
  base="$base_arg"
fi
wt_path="../$wt_name"

# mkdir 原子锁:目录已存在或并行建树竞态即失败,消除 check-then-act 窗口(git worktree add 接受已存在的空目录)
mkdir "$wt_path" 2>/dev/null || die "目录已存在或被并行建树占用:$wt_path"

# 建树建支:分支已存在则直接 checkout 进新树,否则基于基分支创建(默认 master)
if git show-ref --verify --quiet "refs/heads/$branch"; then
  git worktree add "$wt_path" "$branch"
else
  git worktree add "$wt_path" -b "$branch" "$base"
fi

if [[ "$is_docs" -eq 1 ]]; then
  echo "已创建文档树:$wt_path($branch,基分支 $base);文档树不分端口/库,无需 .env 适配。"
  echo "打开窗口:code $wt_path"
  exit 0
fi

# 端口分配:记录登记剔除 + netstat 实测占用剔除
port_busy() { netstat -ano 2>/dev/null | grep -qE ":$1[[:space:]].*LISTENING"; }

allocate_port() {
  local -n pool=$1
  local p
  for p in "${pool[@]}"; do
    if [[ -f "$RECORD_FILE" ]] && { cut -f2 "$RECORD_FILE" | grep -qx "$p" || cut -f3 "$RECORD_FILE" | grep -qx "$p"; }; then
      continue
    fi
    port_busy "$p" && continue
    echo "$p"
    return 0
  done
  return 1
}

next_port=$(allocate_port NEXT_PORT_POOL) || die "端口列表耗尽(Next 3100-3109):请先清理不再使用的工作树(.agents/skills/worktree-pr/scripts/remove-worktree.sh)"
agent_port=$(allocate_port AGENT_PORT_POOL) || die "端口列表耗尽(agent-service 8100-8109):请先清理不再使用的工作树(.agents/skills/worktree-pr/scripts/remove-worktree.sh)"

# 库名编号与 Redis db 索引:取记录中未用的最小编号(主树固定 db 0,业务树从 1 起)
next_w() {
  local used n=1
  used=$(cut -f4 "$RECORD_FILE" 2>/dev/null || true)
  while grep -qx "$n" <<<"$used"; do n=$((n+1)); done
  echo "$n"
}
w=$(next_w)
redis_db=$w

# infra 前置检查与建库(库已存在则跳过,幂等)
docker ps --format '{{.Names}}' 2>/dev/null | grep -qx studybuddy-postgres \
  || die "compose.dev.yaml infra 未启动:先执行 pnpm dev:infra"
docker exec studybuddy-postgres createdb -U studybuddy "studybuddy_w$w" 2>/dev/null \
  || echo "提示:studybuddy_w$w 已存在,跳过建库"
docker exec studybuddy-postgres createdb -U studybuddy "studybuddy_agent_w$w" 2>/dev/null \
  || echo "提示:studybuddy_agent_w$w 已存在,跳过建库"

# .env 五项:优先以主目录 .env 为底(继承真实密钥),无则用 .env.example
touch "$RECORD_FILE"
if [[ -f .env ]]; then cp .env "$wt_path/.env"; else cp .env.example "$wt_path/.env"; fi
replace_env() {
  if grep -q "^$1=" "$wt_path/.env"; then
    sed -i "s|^$1=.*|$1=$2|" "$wt_path/.env"
  else
    printf '%s=%s\n' "$1" "$2" >> "$wt_path/.env"
  fi
}
replace_env BETTER_AUTH_URL "http://localhost:$next_port"
replace_env DATABASE_URL "postgresql://studybuddy:studybuddy@localhost:5432/studybuddy_w$w"
replace_env AGENT_STORAGE_URL "postgresql+asyncpg://studybuddy:studybuddy@127.0.0.1:5432/studybuddy_agent_w$w"
replace_env AGENT_SERVICE_URL "http://127.0.0.1:$agent_port"
replace_env REDIS_URL "redis://localhost:6379/$redis_db"

# 登记分配记录(末列基分支,worktree-pr 收束时回读作 PR 目标)
printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$wt_name" "$next_port" "$agent_port" "$w" "$redis_db" "$base" >> "$RECORD_FILE"

echo "已创建工作树:$wt_path($branch,基分支 $base)"
echo "  Next 端口:$next_port(pnpm dev -- -p $next_port)"
echo "  agent-service 端口:$agent_port(launch.json 的 --port 手工改为 $agent_port)"
echo "  业务库:studybuddy_w$w | 框架库:studybuddy_agent_w$w | Redis db:$redis_db"
echo "  .env 五项已写入;若以 .env.example 为底,补填 BETTER_AUTH_SECRET 等占位项"
echo "  依赖安装:pnpm install --frozen-lockfile 与 agent-service 内 uv sync"
echo "  打开窗口:code $wt_path"
