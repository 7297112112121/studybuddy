/**
 * 服务实例启动引导(register 于新服务实例启动时一次性执行,须完成后才
 * 接受请求):Node 运行时注册根管理员(环境变量配置即启用,见 auth/root-admin)。
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { bootstrapRootAdmin } = await import(
      "@/feature/auth/infrastructure/root-admin"
    );
    await bootstrapRootAdmin();
    const { logger } = await import("@/config/logger");
    const { cleanupExpiredObservability } = await import(
      "@/feature/observability/application/usecases/service"
    );
    void cleanupExpiredObservability().catch((error) => {
      logger.error({ err: error }, "观测数据过期清理失败");
    });
  }
}
