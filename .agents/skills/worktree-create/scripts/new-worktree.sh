#!/usr/bin/env bash
# worktree 一站式创建:前置占用双查/自动取号/基分支拉齐 → 建分支建树 → 端口与库名分配(.env 五项/.worktree-ports)
# → 依赖安装 → 数据库迁移与种子账户 → 推送分支与事件流登记等待 → 自检 PASS/FAIL 输出。
# 端口逻辑:自建端口池(Next 3100-3109,agent-service 8100-8109)→ 剔除记录文件中已被
# 其他工作树登记的端口 → netstat 实测本机占用再剔除 → 取首个空闲;全占用报「端口列表耗尽」。
# 用法(仅主树可调用,其他树调用报错退出):
#   bash .agents/skills/worktree-create/scripts/new-worktree.sh AXY-33 calendar-export   → feat/AXY-33-calendar-export
#   bash .agents/skills/worktree-create/scripts/new-worktree.sh docs:DOC-1-foo           → docs/DOC-1-foo(纯文档树,不分端口/库)
#   bash .agents/skills/worktree-create/scripts/new-worktree.sh docs:foo                 → 自动取号 docs/DOC-<N>-foo
#   bash .agents/skills/worktree-create/scripts/new-worktree.sh chore:CHORE-1-foo        → chore/CHORE-1-foo(分配端口/库)
#   bash .agents/skills/worktree-create/scripts/new-worktree.sh skill:foo                → 自动取号 skill/SKILL-<N>-foo
#   前缀白名单:chore/fix/refactor/perf/skill/ci/ui,其余前缀报错退出;dependabot 为机器人自动分支,不经本脚本建树。
#   未带编号的 <prefix>:<slug> 经 node scripts/ai-state/replay.mjs next-id <TYPE> 自动取号;<prefix>:<TYPE>-N-<slug> 直接使用(兼容旧用法)。
# 选项:
#   --no-push     跳过分支推送与事件流登记等待
#   --no-install  跳过 pnpm install --frozen-lockfile、agent-service 内 uv sync --system-certs 与数据库迁移/种子
# 末位可选位置参数 <基分支>:新分支的基分支,默认 master;非 master 基分支属特殊必要,须经开发者确认后传入。
# 基分支拉齐由脚本自动完成(git fetch origin <基分支> + 主树位于基分支时 merge --ff-only),以 origin/<基分支> 为起点。
# 前置:仅允许在主工作树执行;业务树需 compose.dev.yaml infra 已启动(pnpm dev:infra)。
set -euo pipefail

NEXT_PORT_POOL=(3100 3101 3102 3103 3104 3105 3106 3107 3108 3109)
AGENT_PORT_POOL=(8100 8101 8102 8103 8104 8105 8106 8107 8108 8109)
# 端口/库名分配记录(主目录本地产物,gitignore):工作树名 \t Next端口 \t agent端口 \t 库名编号 \t Redis db \t 基分支
# docs 树也写一行(端口/库列留空,第 6 列记基分支),收束侧统一回读基分支。
RECORD_FILE=".worktree-ports"

die() { echo "错误:$1" >&2; exit 1; }

toplevel=$(git rev-parse --show-toplevel 2>/dev/null) || die "不在 git 仓库内"
cd "$toplevel"
common_dir=$(git rev-parse --git-common-dir 2>/dev/null) || die "不在 git 仓库内"
[[ "$common_dir" == ".git" ]] || die "请在主工作树(主目录)执行本脚本,端口/库名记录归主目录所有"

no_push=0
no_install=0
pos=()
for arg in "$@"; do
  case "$arg" in
    --no-push) no_push=1 ;;
    --no-install) no_install=1 ;;
    -*) die "未知选项:$arg(支持 --no-push 与 --no-install)" ;;
    *) pos+=("$arg") ;;
  esac
done
set -- ${pos[@]+"${pos[@]}"}
[[ $# -ge 1 ]] || die "用法:bash .agents/skills/worktree-create/scripts/new-worktree.sh <AXY-N> <slug> | docs:|chore:|fix:|refactor:|perf:|skill:|ci:|ui:<slug> [基分支] [--no-push] [--no-install]"

# 自动取号:未带编号的 <slug> 经 replay.mjs next-id <TYPE> 取 max+1;带编号(<TYPE>-N-<slug>)直接使用
declare -A id_of=([docs]=DOC [chore]=CHORE [fix]=FIX [refactor]=REF [perf]=PERF [skill]=SKILL [ci]=CI [ui]=UI)
resolve_name() {
  local name="$1" type_id="$2"
  if [[ ! "$name" =~ ^${type_id}-[0-9]+(-.+)?$ ]]; then
    local new_id
    new_id=$(node scripts/ai-state/replay.mjs next-id "$type_id" 2>/dev/null | tail -1) || new_id=""
    [[ "$new_id" =~ ^${type_id}-[0-9]+$ ]] || die "自动取号失败(replay.mjs next-id $type_id):$new_id"
    name="${new_id}-${name}"
  fi
  echo "$name"
}

if [[ "$1" == docs:* ]]; then
  [[ $# -le 2 ]] || die "参数过多:至多 <规格> <基分支>"
  raw="${1#docs:}"
  [[ -n "$raw" ]] || die "docs 分支名不得为空:docs:<slug>"
  [[ "$raw" =~ ^[^[:space:]]+$ ]] || die "slug 不得含空白:$raw"
  name=$(resolve_name "$raw" DOC)
  prefix="docs"
  branch="docs/$name"
  wt_name="studybuddy-wt-docs-$name"
  is_docs=1
  base_arg="${2:-}"
elif [[ "$1" == *:* ]]; then
  [[ $# -le 2 ]] || die "参数过多:至多 <规格> <基分支>"
  prefix="${1%%:*}"; raw="${1#*:}"
  [[ "$prefix" =~ ^(chore|fix|refactor|perf|skill|ci|ui)$ ]] || die "非法前缀:$prefix(白名单:chore/fix/refactor/perf/skill/ci/ui;dependabot 不经本脚本建树)"
  [[ -n "$raw" ]] || die "分支名不得为空:<prefix>:<slug>"
  [[ "$raw" =~ ^[^[:space:]]+$ ]] || die "slug 不得含空白:$raw"
  name=$(resolve_name "$raw" "${id_of[$prefix]}")
  branch="$prefix/$name"
  wt_name="studybuddy-wt-$prefix-$name"
  is_docs=0
  base_arg="${2:-}"
elif [[ $# -eq 2 || $# -eq 3 ]]; then
  axy="$1"; slug="$2"
  [[ "$axy" =~ ^AXY-[0-9]+$ ]] || die "故事任务标识须形如 AXY-N(编号来自故事池预登记):$axy"
  [[ -n "$slug" ]] || die "slug 不得为空"
  name="$axy-$slug"
  branch="feat/$name"
  wt_name="studybuddy-wt-${axy}"
  is_docs=0
  base_arg="${3:-}"
else
  die "用法:bash .agents/skills/worktree-create/scripts/new-worktree.sh <AXY-N> <slug> | docs:|chore:|fix:|refactor:|perf:|skill:|ci:|ui:<slug> [基分支] [--no-push] [--no-install]"
fi

# 任务编号(事件流 task_id):从 name 取 TYPE-N
task_id=$(printf '%s' "$name" | sed -nE 's/^([A-Z]+-[0-9]+)(-.*)?$/\1/p')
[[ -n "$task_id" ]] || die "无法从分支名解析任务编号 TYPE-N:$name"

wt_path="../$wt_name"

# 前置占用双查:worktree list(分支/树名) + 事件流(已准出/已准入在途拒绝;待准入 pending 允许)
wt_list=$(git worktree list --porcelain)
if grep -qE "^branch refs/heads/${branch}$" <<<"$wt_list"; then
  die "分支已被工作树占用:$branch(先 git worktree list 核对,或收束既有树)"
fi
if grep -qE "^worktree .*/${wt_name}$" <<<"$wt_list"; then
  die "工作树名已占用:$wt_name"
fi
if command -v node >/dev/null 2>&1 && [[ -f scripts/ai-state/replay.mjs ]]; then
  trace_out=$(node scripts/ai-state/replay.mjs trace "$task_id" 2>/dev/null || true)
  if grep -q '"to_state":"exited"' <<<"$trace_out"; then
    die "任务编号 $task_id 已在事件流准出(禁止重复建树/撞号):先 node scripts/ai-state/replay.mjs trace $task_id 核对"
  elif grep -q '"to_state":"admitted"' <<<"$trace_out"; then
    die "任务编号 $task_id 已准入在途(禁止重复建树/撞号):先 node scripts/ai-state/replay.mjs trace $task_id 核对"
  elif grep -q '"task_id"' <<<"$trace_out"; then
    echo "说明:任务编号 $task_id 为待准入(pending),无活跃分支/树,允许建树" >&2
  elif ! grep -q '事件流中无' <<<"$trace_out"; then
    echo "警告:事件流占用核对未取得结果(网络或脚本异常),继续建树;登记由状态机拒绝兜底" >&2
  fi
else
  die "缺少 node 或 scripts/ai-state/replay.mjs,无法核对事件流占用"
fi

# 基分支:默认 master;指定时须为已存在的本地/远程分支
base="master"
if [[ -n "${base_arg:-}" ]]; then
  git rev-parse --verify --quiet "$base_arg^{commit}" >/dev/null \
    || die "基分支不存在:$base_arg(本地分支名或 origin/<分支名> 均可)"
  base="$base_arg"
fi

# 基分支拉齐:fetch 远端后用 origin/<基分支> 作起点(规避 git pull --ff-only 多跟踪分支报错坑)
fetch_branch="${base#origin/}"
if git fetch origin "$fetch_branch" >/dev/null 2>&1; then
  if [[ "$base" != origin/* ]] && git rev-parse --verify --quiet "refs/remotes/origin/$base^{commit}" >/dev/null; then
    cur_branch=$(git rev-parse --abbrev-ref HEAD)
    if [[ "$cur_branch" == "$base" ]] && [[ "$(git rev-parse HEAD)" != "$(git rev-parse "refs/remotes/origin/$base")" ]]; then
      git merge --ff-only "refs/remotes/origin/$base" >/dev/null 2>&1 \
        || die "主树基分支 $base 无法快进拉齐(存在未提交改动或分叉):请手工处理后重试"
    fi
  fi
else
  echo "提示:无法从 origin 拉取基分支 $fetch_branch,使用本地引用" >&2
fi
start_ref="$base"
if [[ "$base" != origin/* ]] && git rev-parse --verify --quiet "refs/remotes/origin/$base^{commit}" >/dev/null; then
  start_ref="origin/$base"
fi
git rev-parse --verify --quiet "$start_ref^{commit}" >/dev/null || die "基分支引用不存在:$start_ref"
start_sha=$(git rev-parse --short "$start_ref")

# mkdir 原子锁:目录已存在或并行建树竞态即失败,消除 check-then-act 窗口(git worktree add 接受已存在的空目录)
mkdir "$wt_path" 2>/dev/null || die "目录已存在或被并行建树占用:$wt_path"

# 建树建支:分支已存在则直接 checkout 进新树,否则基于基分支最新起点创建
if git show-ref --verify --quiet "refs/heads/$branch"; then
  git worktree add "$wt_path" "$branch"
else
  git worktree add "$wt_path" -b "$branch" "$start_ref"
fi

next_port=""
agent_port=""
w=""
redis_db=""

if [[ "$is_docs" -eq 1 ]]; then
  touch "$RECORD_FILE"
  # docs 树记录行:端口/库列留空,第 6 列记基分支(收束侧统一回读)
  printf '%s\t\t\t\t\t%s\n' "$wt_name" "$base" >> "$RECORD_FILE"
else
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
fi

fail_count=0
pass() { echo "  [PASS] $1"; }
fail() { echo "  [FAIL] $1"; fail_count=$((fail_count+1)); }
skip() { echo "  [SKIP] $1"; }

wait_registered() {
  local deadline=$(( $(date +%s) + $1 ))
  while (( $(date +%s) < deadline )); do
    if node scripts/ai-state/replay.mjs trace "$task_id" 2>/dev/null | grep -q '"task_id"'; then
      return 0
    fi
    sleep 5
  done
  return 1
}

echo "已创建工作树:$wt_path($branch,基分支 $base)"
if [[ "$is_docs" -eq 1 ]]; then
  echo "  文档树不分端口/库,无需 .env 适配"
else
  echo "  Next 端口:$next_port(pnpm dev -- -p $next_port)"
  echo "  agent-service 端口:$agent_port(launch.json 的 --port 手工改为 $agent_port)"
  echo "  业务库:studybuddy_w$w | 框架库:studybuddy_agent_w$w | Redis db:$redis_db"
  echo "  .env 五项已写入;若以 .env.example 为底,补填 BETTER_AUTH_SECRET 等占位项"
fi

echo "自检:"
pass "主树执行"
pass "分支/树名占用与事件流双查($task_id 未准出/未准入在途)"
pass "基分支拉齐(基分支=$base,起点=$start_ref@$start_sha)"

if awk -F'\t' -v n="$wt_name" '$1==n' "$RECORD_FILE" | grep -q .; then
  pass "分配记录行已登记(.worktree-ports)"
else
  fail "分配记录行缺失(.worktree-ports)"
fi

if [[ "$is_docs" -eq 1 ]]; then
  skip ".env 五项(docs 树不分端口/库)"
else
  env_ok=1
  check_env() { grep -qx "$1=$2" "$wt_path/.env" || env_ok=0; }
  check_env BETTER_AUTH_URL "http://localhost:$next_port"
  check_env DATABASE_URL "postgresql://studybuddy:studybuddy@localhost:5432/studybuddy_w$w"
  check_env AGENT_STORAGE_URL "postgresql+asyncpg://studybuddy:studybuddy@127.0.0.1:5432/studybuddy_agent_w$w"
  check_env AGENT_SERVICE_URL "http://127.0.0.1:$agent_port"
  check_env REDIS_URL "redis://localhost:6379/$redis_db"
  if [[ $env_ok -eq 1 ]]; then
    pass ".env 五项与端口/库名一致"
  else
    fail ".env 五项与端口/库名不一致"
  fi
fi

if [[ $no_install -eq 1 ]]; then
  skip "依赖安装(pnpm install/uv sync --system-certs,--no-install)"
elif [[ "$is_docs" -eq 1 ]]; then
  skip "pnpm install(docs 树可暂缓,如需经 run 技能)"
else
  if (cd "$wt_path" && pnpm install --frozen-lockfile >/dev/null 2>&1); then
    pass "pnpm install --frozen-lockfile"
  else
    fail "pnpm install --frozen-lockfile(进树手动执行查看错误)"
  fi
  if [[ -f "$wt_path/agent-service/pyproject.toml" ]]; then
    if command -v uv >/dev/null 2>&1 && (cd "$wt_path/agent-service" && uv sync --system-certs >/dev/null 2>&1); then
      pass "uv sync --system-certs(agent-service)"
    else
      fail "uv sync --system-certs(agent-service;确认 uv 可用后进 agent-service 目录执行)"
    fi
  fi
fi

if [[ "$is_docs" -eq 1 ]]; then
  skip "数据库迁移与种子(docs 树不分端口/库)"
elif [[ $no_install -eq 1 ]]; then
  skip "数据库迁移与种子(--no-install;安装依赖后按 worktree-create 步骤 2 补跑)"
else
  if (cd "$wt_path" && set -a && . ./.env && set +a && pnpm db:migrate >/dev/null 2>&1); then
    pass "数据库迁移(pnpm db:migrate)"
    if [[ -f "$wt_path/scripts/seeds/dev-user.sql" ]]; then
      if docker exec -i studybuddy-postgres psql -U studybuddy -d "studybuddy_w$w" -v ON_ERROR_STOP=1 < "$wt_path/scripts/seeds/dev-user.sql" >/dev/null 2>&1; then
        pass "种子账户已写入(海渝;scripts/seeds/dev-user.sql)"
      else
        fail "种子账户写入失败(scripts/seeds/dev-user.sql)"
      fi
    else
      fail "缺少种子文件:scripts/seeds/dev-user.sql"
    fi
  else
    fail "数据库迁移失败(pnpm db:migrate;进树查看,确认 .env 的 DATABASE_URL 指向 studybuddy_w$w)"
  fi
fi

if [[ $no_push -eq 1 ]]; then
  skip "推送与事件流登记(--no-push)"
else
  if git -C "$wt_path" push -u origin "$branch" >/dev/null 2>&1; then
    pass "分支已推送(create 事件自动登记触发)"
    registered=0
    wait_registered 120 && registered=1
    if [[ $registered -eq 0 ]]; then
      if gh workflow run ai-state-register.yml -f task_id="$task_id" >/dev/null 2>&1; then
        wait_registered 120 && registered=1
      fi
    fi
    if [[ $registered -eq 1 ]]; then
      pass "事件流 task_registered($task_id)"
    else
      fail "事件流 task_registered($task_id):超时未登记,检查 gh run list --workflow=ai-state-register.yml"
    fi
  else
    fail "分支推送失败:手动 git -C $wt_path push -u origin $branch 后核对登记"
    fail "事件流 task_registered($task_id)(未推送)"
  fi
fi

echo "  打开窗口:code $wt_path"

if [[ $fail_count -gt 0 ]]; then
  echo "自检结果:$fail_count 项失败,修复后再继续"
  exit 1
fi
echo "自检全过"