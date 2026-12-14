#!/usr/bin/env bash
# 构建 Piston 语言包内置镜像(ADR-0044 部署面)
# 用法:bash scripts/build-piston-image.sh [离线包输出路径.tar]
# 前提:本地已有外挂包卷 studybuddy-piston-packages(ppman 安装态语言包)与
#        Dockerfile.piston 钉版的基础镜像。
# 产物:studybuddy-piston:packages 镜像(compose.dev.yaml 的 piston 服务消费);
#        给出输出路径时追加 docker save 离线包,部署机 docker load -i 导入。
# 换语言包版本:向包卷重新 ppman install 后重跑本脚本。
set -euo pipefail

IMAGE="studybuddy-piston:packages"
VOLUME="studybuddy-piston-packages"
CTX=".piston-build"

mkdir -p "$CTX/packages"

# 从包卷导出 ppman 安装态(临时容器 + docker cp,规避 Git Bash 绑定挂载路径转换)
MSYS_NO_PATHCONV=1 docker run -d --name piston-pkg-export -v "$VOLUME":/pkgs alpine sleep 600 >/dev/null
docker cp piston-pkg-export:/pkgs/. "$CTX/packages/"
docker rm -f piston-pkg-export >/dev/null

# 剥离 pkg.tar.gz 安装缓存:装完即冗余,运行时不读,仅重装/升级时需向包源重取
find "$CTX/packages" -name pkg.tar.gz -type f -delete

cp Dockerfile.piston "$CTX/Dockerfile.piston"
docker build -f "$CTX/Dockerfile.piston" -t "$IMAGE" "$CTX"
rm -rf "$CTX"

echo "已构建 $IMAGE"
if [ $# -ge 1 ]; then
  docker save "$IMAGE" -o "$1"
  echo "已导出离线包 $1(部署机:docker load -i $(basename "$1"))"
fi
