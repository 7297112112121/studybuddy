/**
 * 服务实例启动引导(register 于新服务实例启动时一次性执行,须完成后才
 * 接受请求):Node 运行时注入根管理员(环境变量可覆盖,见 auth/root-admin)。
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { ensureRootAdmin } = await import(
      "@/feature/auth/infrastructure/root-admin"
    );
    await ensureRootAdmin();
  }
}
