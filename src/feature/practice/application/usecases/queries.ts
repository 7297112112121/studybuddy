/**
 * 文件作用:练习读路径 service(统一接口端点调用,Drizzle 查询封装);
 * 入参校验统一在契约切面完成,查询信任切面产出的合法入参,恒带账号条件。
 */
import { and, eq } from "drizzle-orm";

import { db } from "@/config/db";
import { practiceProgress } from "@/db/schema";
import type {
  PracticeProgressQuery,
  PracticeProgressView,
} from "@/feature/practice/validation";

/** 作用:按账号与科目/章节读本人当前练习进度;无进度记录返回 null
 *  (未开始态,前端呈现开始入口)。 */
export async function loadProgress(
  userId: string,
  query: PracticeProgressQuery,
): Promise<PracticeProgressView | null> {
  // TODO(plan_and_implement): 单行进度读取(BR-08 业务唯一),行转视图
  void userId;
  void query;
  void db;
  void practiceProgress;
  void and;
  void eq;
  throw new Error("NOT_IMPLEMENTED");
}
