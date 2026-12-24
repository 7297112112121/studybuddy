/**
 * 投送域公共契约出口(唯一公共入口):wire 契约、域错误码与域内纯函数;
 * 外部只从这里引用,不得直连域内文件。
 */
export * from "@/feature/dispatch/validation";
export * from "@/feature/dispatch/error";
export * from "@/feature/dispatch/domain/dispatch-schedule";
