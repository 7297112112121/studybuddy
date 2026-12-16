/**
 * 文件作用:题库读路径 service(统一接口端点调用,Drizzle 查询封装)。
 * 空壳:签名定型,实现归编码阶段(先红后绿)。
 */
import type {
  BankQuestionView,
  BankSubjectView,
} from "@/feature/bank/validation";

/** 作用:按账号读题库分组索引(科目→章节两级,含各章题目数,章节按
 *  名称升序),恒带账号条件。 */
export async function loadBankTree(userId: string): Promise<BankSubjectView[]> {
  // TODO: 分组聚合查询(group by subject, chapter + count)
  throw new Error("NOT_IMPLEMENTED");
}

/** 作用:按账号与科目/章节读该章题目,排序为入库时间升序(追加语义:
 *  先出的题在前),恒带账号条件。 */
export async function listChapterQuestions(
  userId: string,
  subject: string,
  chapter: string,
): Promise<BankQuestionView[]> {
  // TODO: 条件查询(userId + subject + chapter)
  throw new Error("NOT_IMPLEMENTED");
}
