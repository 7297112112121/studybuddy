/**
 * 课堂域路由词汇:定位参数解析与课堂代码定位链接派生(纯函数,无 React)。
 * 页面薄壳只透传 searchParams,解析与回落语义由本模块承接。
 */
import type { Route } from "next";

/** searchParams wire 形状(与 /classroom?codeId= 一致)。 */
export type ClassroomPageParams = { codeId?: string | string[] };

/** searchParams → 定位代码标识:缺省/非法一律归 null,由 store 回落既有选择。 */
export function parseClassroomCodeParam(
  params: ClassroomPageParams,
): string | null {
  const codeId = params.codeId;
  return typeof codeId === "string" && codeId.length > 0 ? codeId : null;
}

/** 课堂代码定位链接(工作台「去课堂运行」入口)。 */
export function classroomCodeHref(codeId: string): Route {
  return `/classroom?codeId=${encodeURIComponent(codeId)}` as Route;
}
