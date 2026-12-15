#!/usr/bin/env bash
# worktree 一站式创建:分支/目录/Next 与 agent-service 端口/PG 与框架库库名/Redis db 索引/.env 五项分配。
# 端口逻辑:自建端口池(Next 3100-3109,agent-service 8100-8109)→ 剔除记录文件中已被
# 其他工作树登记的端口 → netstat 实测本机占用再剔除 → 取首个空闲;全占用报「端口列表耗尽」。
# 用法(仅主树可调用,其他树调用报错退出):
#   bash .agents/skills/worktree-create/scripts/new-worktree.sh AXY-33 calendar-export   → feat/AXY-33-calendar-export
#   bash .agents/skills/worktree-create/scripts/new-worktree.sh docs:foo-bar             → docs/foo-bar(纯文档树,不分端口/库)
#   bash .agents/skills/worktree-create/scripts/new-worktree.sh chore:foo-bar            → chore/foo-bar(通用前缀,分配端口/库)
#   bash .agents/skills/worktree-create/scripts/new-worktree.sh skill:foo-bar            → skill/foo-bar(分配端口/库)
#   bash .agents/skills/worktree-create/scripts/new-worktree.sh ci:foo-bar               → ci/foo-bar(分配端口/库)
#   bash .agents/skills/worktree-create/scripts/new-worktree.sh ui:foo-bar               → ui/foo-bar(分配端口/库)
#   bash .agents/skills/worktree-create/scripts/new-worktree.sh fix:foo-bar              → fix/foo-bar(分配端口/库;需 bug_fix 裁决结论)
#   bash .agents/skills/worktree-create/scripts/new-worktree.sh refactor:foo-bar         → refactor/foo-bar(分配端口/库;需 code_refactor 裁决结论)
#   bash .agents/skills/worktree-create/scripts/new-worktree.sh perf:foo-bar             → perf/foo-bar(分配端口/库)
# 前缀白名单:chore/fix/refactor/perf/skill/ci/ui,其余前缀报错退出;dependabot 为机器人自动分支,不经本脚本建树。
# 各类型准入依据按研发流程纪律(.agents/rules/研发流程纪律.md)分支流程映射表核对。
# 前置:仅允许在主工作树执行;业务树需 compose.dev.yaml infra 已启动(npm run dev:infra)。
set -euo pipefail

NEXT_PORT_POOL=(3100 3101 3102 3103 3104 3105 3106 3107 3108 3109)
AGENT_PORT_POOL=(8100 8101 8102 8103 8104 8105 8106 8107 8108 8109)
# 端口/库名分配记录(主目录本地产物,gitignore):工作树名 \t Next端口 \t agent端口 \t 库名编号 \t Redis db
RECORD_FILE=".worktree-ports"

die() { echo "错误:$1" >&2; exit 1; }

toplevel=$(git rev-parse --show-toplevel 2>/dev/null) || die "不在 git 仓库内"
cd "$toplevel"
common_dir=$(git rev-parse --git-common-dir 2>/dev/null) || die "不在 git 仓库内"
[[ "$common_dir" == ".git" ]] || die "请在主工作树(主目录)执行本脚本,端口/库名记录归主目录所有"

[[ $# -ge 1 ]] || die "用法:bash .agents/skills/worktree-create/scripts/new-worktree.sh AXY-N <slug> | docs:<slug> | chore:|fix:|refactor:|perf:|skill:|ci:|ui:<slug>"

if [[ "$1" == docs:* ]]; then
  slug="${1#docs:}"
  [[ -n "$slug" ]] || die "docs 分支名不得为空:docs:<slug>"
  branch="docs/$slug"
  wt_name="studybuddy-wt-docs-$slug"
  is_docs=1
elif [[ "$1" == *:* ]]; then
  prefix="${1%%:*}"; name="${1#*:}"
  [[ "$prefix" =~ ^[a-z][a-z0-9-]*$ ]] || die "非法前缀:$prefix(限小写字母/数字/连字符)"
  [[ "$prefix" =~ ^(chore|fix|refactor|perf|skill|ci|ui)$ ]] || die "非法前缀:$prefix(白名单:chore/fix/refactor/perf/skill/ci/ui;dependabot 不经本脚本建树)"
  [[ -n "$name" ]] || die "分支名不得为空:<prefix>:<slug>"
  branch="$prefix/$name"
  wt_name="studybuddy-wt-$prefix-$name"
  is_docs=0
elif [[ $# -eq 2 ]]; then
  axy="$1"; slug="$2"
  branch="feat/${axy}-${slug}"
  wt_name="studybuddy-wt-${axy}"
  is_docs=0
else
  die "用法:bash .agents/skills/worktree-create/scripts/new-worktree.sh AXY-N <slug> | docs:<slug> | chore:|fix:|refactor:|perf:|skill:|ci:|ui:<slug>"
fi
wt_path="../$wt_name"

[[ ! -e "$wt_path" ]] || die "目录已存在:$wt_path"

# 建树建支:分支已存在则直接 checkout 进新树,否则基于 master 创建
if git show-ref --verify --quiet "refs/heads/$branch"; then
  git worktree add "$wt_path" "$branch"
else
  git worktree add "$wt_path" -b "$branch" master
fi

if [[ "$is_docs" -eq 1 ]]; then
  echo "已创建文档树:$wt_path($branch);文档树不分端口/库,无需 .env 适配。"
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
  || die "compose.dev.yaml infra 未启动:先执行 npm run dev:infra"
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

# 登记分配记录
printf '%s\t%s\t%s\t%s\t%s\n' "$wt_name" "$next_port" "$agent_port" "$w" "$redis_db" >> "$RECORD_FILE"

echo "已创建工作树:$wt_path($branch)"
echo "  Next 端口:$next_port(npm run dev -- -p $next_port)"
echo "  agent-service 端口:$agent_port(launch.json 的 --port 手工改为 $agent_port)"
echo "  业务库:studybuddy_w$w | 框架库:studybuddy_agent_w$w | Redis db:$redis_db"
echo "  .env 五项已写入;若以 .env.example 为底,补填 BETTER_AUTH_SECRET 等占位项"
echo "  依赖安装:npm ci 与 agent-service 内 uv sync"
echo "  打开窗口:code $wt_path"
