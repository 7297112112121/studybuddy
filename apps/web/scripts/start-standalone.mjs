/**
 * 启动 Next.js standalone 生产产物（与 Dockerfile 运行形态一致）。
 * standalone 产物不含 public 与 .next/static，按 Next 输出文档先在运行前带入；
 * 监听地址固定 0.0.0.0（同 Dockerfile）——standalone server.js 会把 shell 的
 * HOSTNAME 环境变量当作绑定地址，避免 CI/本机绑定到机器名地址。
 */
import { cpSync, existsSync, rmSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = process.cwd();
const standaloneDir = path.join(root, ".next", "standalone");
// REF-4 workspace 布局下 Next 16 standalone 产物嵌套镜像工作区结构:
// server.js 在 standalone/apps/web/(单体布局旧路径 standalone/server.js 保底兼容)
const appDir = path.join(standaloneDir, "apps", "web");
const serverDir = existsSync(path.join(standaloneDir, "server.js"))
  ? standaloneDir
  : appDir;
const serverFile = path.join(serverDir, "server.js");

if (!existsSync(serverFile)) {
  console.error(
    "[start-standalone] 未找到 .next/standalone/*/server.js，请先执行 pnpm build",
  );
  process.exit(1);
}

for (const [src, dest] of [
  [path.join(root, ".next", "static"), path.join(serverDir, ".next", "static")],
  [path.join(root, "public"), path.join(serverDir, "public")],
]) {
  if (!existsSync(src)) continue;
  rmSync(dest, { recursive: true, force: true });
  cpSync(src, dest, { recursive: true });
}

process.env.NODE_ENV ??= "production";
process.env.HOSTNAME = "0.0.0.0";
process.chdir(serverDir);
await import(pathToFileURL(serverFile).href);
