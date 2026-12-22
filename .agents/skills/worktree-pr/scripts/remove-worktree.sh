#!/usr/bin/env bash
# worktree 清理:移除工作树、释放端口/库名分配记录、可选删库与删本地/远程分支。
# 合并动作本身走 worktree-pr 技能(squash PR),本脚本只做环境回收。
# 用法(仅主树可调用,其他树调用报错退出):
#   bash .agents/skills/worktree-pr/scripts/remove-worktree.sh studybuddy-wt-AXY-33(或简写 AXY-33)
#   bash .agents/skills/worktree-pr/scripts/remove-worktree.sh AXY-33 -y   # 非交互全自动(调用方须已确认 PR 已合并)
#   文档树须用全称 studybuddy-wt-docs-DOC-N-<slug>(简写不匹配)
# 前置:交互模式(无 -y)逐项询问删库/删分支;非交互无 -y 时报错退出,防静默误删。
# 删分支同时删除本地与远程分支(远端无该分支则跳过);docs 树记录行无库编号,跳过删库。
set -euo pipefail

RECORD_FILE=".worktree-ports"

die() { echo "错误:$1" >&2; exit 1; }

toplevel=$(git rev-parse --show-toplevel 2>/dev/null) || die "不在 git 仓库内"
cd "$toplevel"
common_dir=$(git rev-parse --git-common-dir 2>/dev/null) || die "不在 git 仓库内"
[[ "$common_dir" == ".git" ]] || die "请在主工作树(主目录)执行本脚本"

[[ $# -eq 1 || $# -eq 2 && "$2" == "-y" ]] || die "用法:bash .agents/skills/worktree-pr/scripts/remove-worktree.sh <工作树名|AXY-N> [-y]"
name="$1"
assume_yes=0
[[ $# -eq 2 ]] && assume_yes=1
[[ "$name" == studybuddy-wt-* ]] || name="studybuddy-wt-$name"
wt_path="../$name"

git worktree list --porcelain | grep -q "worktree.*/$name$" || die "工作树不存在:$name"
git -C "$wt_path" diff --quiet && git -C "$wt_path" diff --cached --quiet \
  || die "工作树存在未提交变更,先提交或 stash 后再清理"

branch=$(git -C "$wt_path" branch --show-current)

# 先取本树分配记录(库名编号/Redis db),删库只动本树,不碰其他活跃工作树
record_line=""
if [[ -f "$RECORD_FILE" ]]; then
  record_line=$(awk -F'\t' -v n="$name" '$1==n' "$RECORD_FILE")
fi
w_num=$(printf '%s' "$record_line" | cut -f4)

if [[ $assume_yes -eq 1 ]]; then
  drop_dbs=1
  del_branch=1
else
  read -r -p "删除业务库 studybuddy_w* 与框架库 studybuddy_agent_w*?(y/N) " ans
  drop_dbs=0
  [[ "$ans" == "y" || "$ans" == "Y" ]] && drop_dbs=1

  read -r -p "删除本地与远程分支 $branch?(已合入 master 才建议,worktree-pr 完成后通常应删)(y/N) " ans
  del_branch=0
  [[ "$ans" == "y" || "$ans" == "Y" ]] && del_branch=1
fi

# 移除工作树:Windows 下 node_modules 目录锁可使目录删除失败而注册表已移除,
# 先重查注册表——仍在则 --force 重试;已移除则补删残留目录(瞬时锁重试一次)
if ! git worktree remove "$wt_path" 2>/dev/null; then
  if git worktree list --porcelain | grep -q "worktree.*/$name$"; then
    git worktree remove --force "$wt_path" || die "工作树移除失败,请手动处理:$wt_path"
  else
    rm -rf "$wt_path" || { sleep 2; rm -rf "$wt_path"; } \
      || die "残留目录清理失败,请手动删除:$wt_path"
  fi
fi

# 释放分配记录行(按工作树名整行删除)
if [[ -f "$RECORD_FILE" ]]; then
  awk -F'\t' -v n="$name" '$1!=n' "$RECORD_FILE" > "$RECORD_FILE.tmp" && mv "$RECORD_FILE.tmp" "$RECORD_FILE"
fi

if [[ "$drop_dbs" -eq 1 && -n "$w_num" ]]; then
  for w in "$w_num"; do
    docker exec studybuddy-postgres dropdb -U studybuddy "studybuddy_w$w" 2>/dev/null \
      && echo "已删库:studybuddy_w$w"
    docker exec studybuddy-postgres dropdb -U studybuddy "studybuddy_agent_w$w" 2>/dev/null \
      && echo "已删库:studybuddy_agent_w$w"
  done
fi

if [[ "$del_branch" -eq 1 ]]; then
  git branch -D "$branch"
  if git ls-remote --exit-code --heads origin "$branch" >/dev/null 2>&1; then
    if git push origin --delete "$branch" >/dev/null 2>&1; then
      echo "已删远程分支:$branch"
    else
      echo "警告:远程分支 $branch 删除失败,请手动 git push origin --delete $branch" >&2
    fi
  else
    echo "提示:远程无分支 $branch,跳过删远程分支"
  fi
fi

echo "已清理:$name(端口与库名记录已释放)"
