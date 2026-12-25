# syntax=docker/dockerfile:1
# PM 应用镜像(治理段部署编排):apps/pm Next.js standalone 多阶段构建。
# 纪律与主 Dockerfile 一致(ADR-0016/0022):构建期不注入任何应用环境变量,
# 运行时所需机密只经服务器本地 .env 提供,从不进入镜像。
# 与 web 主镜像分离:pm 独立 compose project(compose.pm.yaml)、独立库、
# 端口只绑宿主机回环(访问一律经 SSH 端口转发,开发者裁决)。

# ---- 阶段 1:依赖 ----
# pm 无 workspace 内部依赖(apps/pm/package.json 无 workspace:*),
# 仅随根清单 + apps/pm 清单;--ignore-scripts 跳过根 prepare(git config core.hooksPath,
# 容器内无 git 也无需本地钩子),同主 Dockerfile。
FROM node:26.13-alpine AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/pm/package.json apps/pm/package.json
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    npm i -g pnpm@12.29.0 && \
    pnpm install --frozen-lockfile --ignore-scripts

# ---- 阶段 2:构建 ----
FROM node:26.13-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# build:pm 委托 pnpm --filter;迁移件 drizzle-orm/postgres 在 pnpm 隔离布局下
# 经符号链接落位,cp -rL 解引用实体化供 runner 层直拷(同主 Dockerfile)。
RUN npm i -g pnpm@12.29.0 && pnpm run build:pm && \
    mkdir -p /migrator && \
    cp -rL apps/pm/node_modules/drizzle-orm /migrator/drizzle-orm && \
    cp -rL apps/pm/node_modules/postgres /migrator/postgres

# ---- 阶段 3:运行 ----
# standalone 产物不含 .next/static,需按官方 output 文档手工带入(pm 无 public 目录);
# server.js 通过 PORT / HOSTNAME 环境变量监听(默认 0.0.0.0:4500)
FROM node:26.13-alpine AS runner
# 基础包升级(ADR-0018 Trivy 镜像门禁):与主 Dockerfile 同纪律
RUN apk upgrade --no-cache
WORKDIR /app
ENV NODE_ENV=production \
    HOSTNAME=0.0.0.0 \
    PORT=4500
COPY --from=build --chown=node:node /app/apps/pm/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/pm/.next/static ./apps/pm/.next/static
# 迁移执行件(apps/pm/scripts/db-migrate.mjs):drizzle-orm / postgres 两包从构建层
# 整包带入——standalone 追踪只含应用实际导入的文件,不保证 migrator 子路径存在;
# 迁移 SQL 与执行脚本一并入镜像,部署期在服务器上按记账表(drizzle_pm schema)增量应用。
COPY --from=build --chown=node:node /migrator/drizzle-orm ./node_modules/drizzle-orm
COPY --from=build --chown=node:node /migrator/postgres ./node_modules/postgres
COPY --from=build --chown=node:node /app/apps/pm/src/db/migrations ./src/db/migrations
COPY --chown=node:node apps/pm/scripts/db-migrate.mjs ./db-migrate.mjs
# 剥离 npm:纯构建期工具,运行时只需 node 二进制(Trivy HIGH CVE 剥离纪律,同主 Dockerfile)
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
USER node
EXPOSE 4500
CMD ["node", "apps/pm/server.js"]
