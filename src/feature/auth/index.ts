/**
 * 认证模块顶入口（公共契约出口）。
 *
 * 公共契约只从此处导出（依赖规则矩阵：app 跨模块仅可 import 顶入口，禁深
 * 路径）；模块内部文件一律相对导入、禁止自引用本文件。
 * UI 层（components/forms）在 src/feature/auth/presentation；注册写路径已
 * 收编为统一接口端点（评审裁决:server actions 废除,客户端写流程链在
 * presentation/actions/forms.ts）。
 */
export { getCurrentSession } from "./application/usecases/queries";
export type { AuthSession } from "./application/usecases/queries";
export { authClient } from "./infrastructure/better-auth.client";
