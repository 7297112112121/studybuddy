# PM 栈部署 runbook

PM 应用(deploy-pm.yml 流水线)部署操作与故障处置。真源 compose.pm.yaml + scripts/deploy.sh pm 分支。

## 流水线拓扑

1. push 触发 deploy-pm.yml:`pm` 过滤器(apps/pm/**、Dockerfile.pm、compose.pm.yaml、scripts/deploy.sh、deploy-pm.yml 自身)命中 → build job 产 `studybuddy/pm:<短SHA>` 推 TCR,Trivy gate。
2. deploy-pm job:SSH `studybuddy-dev` 执行 `cd /opt/studybuddy && ./scripts/deploy.sh <sha> pm`。

deploy.sh pm 分支:`docker compose -p studybuddy-pm -f compose.pm.yaml` pull → `--profile tools run --rm migrate`(drizzle 迁移,drizzle_pm schema)→ `up -d --wait` → `curl /login` 探活。

## 服务器事实

- 主机:`studybuddy-dev`,目录 `/opt/studybuddy`;`.env` 含 `POSTGRES_PASSWORD`、`PM_BETTER_AUTH_SECRET`、`APP_PM_IMAGE`。
- 端口只绑宿主机回环:pm 4510、维护 PG 4511;开发者经本地 SSH 端口转发访问 pm,零公网暴露。
- 容器:studybuddy-pm-pm-app-1 / studybuddy-pm-postgres-1;卷 pm_data / pm_exports(EXPORT_DIR=/data/exports)。

## 手动触发(兜底)

```bash
gh workflow run deploy-pm.yml --ref master
gh run watch   # 或 gh run list --workflow deploy-pm.yml 定位 run
```

适用:deploy-paths-filter.yml 自身改动(不在 pm 键内)、pm 过滤器修订前的 deploy-pm.yml 改动、Deploy 被取消后补发。

## 故障对照

| 现象                                | 处置                                                                                              |
| ----------------------------------- | ------------------------------------------------------------------------------------------------- |
| 连续合并后 Deploy PM 显示 cancelled | 前次被取消属预期,重跑被取消的 run 或手动 dispatch                                                 |
| Deploy over SSH 瞬时失败            | 服务器手工重放:`ssh studybuddy-dev "cd /opt/studybuddy && ./scripts/deploy.sh <sha> pm"`          |
| pm_changed=false 但改了编排产物     | 核对 deploy-paths-filter.yml pm 键覆盖面;不在内则手动 dispatch                                           |
| 迁移失败                            | 看 migrate 容器日志:`ssh studybuddy-dev "docker logs studybuddy-pm-migrate-*"`;修后重放 deploy.sh |

## 本地验证(改部署编排后)

```bash
ssh studybuddy-dev "cd /opt/studybuddy && ./scripts/deploy.sh <sha> pm"
curl -s -o /dev/null -w "%{http_code}" http://localhost:4510/login   # 经 SSH 转发,期望 200
```
