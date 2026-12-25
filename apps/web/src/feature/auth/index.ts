/**
 * 认证模块顶入口（公共契约出口）：服务端会话读取等公共契约只从此处导出；
 * 模块内部文件一律相对导入、禁止自引用本文件。
 * UI 层（components/forms）在 src/feature/auth/presentation，消费方深路径
 * 直引（无 presentation 层 barrel，与 plan 域同构）；注册写路径已收编为
 * 统一接口端点（评审裁决:server actions 废除,客户端写流程链在
 * presentation/actions/forms.ts）。
 */
export { getCurrentSession } from "./application/usecases/queries";
export type { AuthSession } from "./application/usecases/queries";
