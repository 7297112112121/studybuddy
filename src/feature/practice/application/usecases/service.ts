/**
 * 文件作用:练习写路径 service(统一接口端点调用,Drizzle 写入封装);
 * 入参校验在契约切面完成,service 信任切面产出的合法入参。
 * 判定落定为单事务:进度行更新与错题记录写入原子提交,失败整事务回滚
 * (TR-01,AC-5 零残卷);判定结果以题库正确答案复核为准(BR-03)。
 */
import { ApiError } from "@/config/error";
import type { PracticeAnswerInput } from "@/feature/practice/validation";
import type { PracticeProgressView } from "@/feature/practice/validation";
import type { PracticeSkipInput } from "@/feature/practice/validation";
import type { PracticeStartInput } from "@/feature/practice/validation";
import type { PracticeAnswerResult } from "@/feature/practice/validation";

/** 作用:开始练习——开/续/重置单行进度:无记录建行(进行中)、进行中
 *  原样返回(续作,AC-3)、已完成重置新一轮(BR-08,上轮不带入);章节
 *  无题拒绝(BR-09,空态由前端指引出题)。 */
export async function startPractice(
  userId: string,
  input: PracticeStartInput,
): Promise<PracticeProgressView> {
  // TODO(plan_and_implement): 空章校验(在库题数为 0 → PRACTICE_CHAPTER_EMPTY)
  //  + 单行 upsert + 视图返回
  void userId;
  void input;
  void ApiError;
  throw new Error("NOT_IMPLEMENTED");
}

/** 作用:提交作答——服务端复核判定后单事务落定:进度行 answered 追加、
 *  skipped 移除该题,答错逐次写入错题记录(BR-06,含作答时点快照
 *  BR-07);完成检测通过后轮状态转 completed(EV-03)。重复提交同题
 *  拒绝(BR-04),已完成轮拒绝(PRACTICE_ROUND_COMPLETED),题目不在库
 *  拒绝(NOT_FOUND,BR-11 由读面过滤呈现)。 */
export async function submitAnswer(
  userId: string,
  input: PracticeAnswerInput,
): Promise<PracticeAnswerResult> {
  // TODO(plan_and_implement): 复核判定 + 单事务落定 + 完成检测
  void userId;
  void input;
  throw new Error("NOT_IMPLEMENTED");
}

/** 作用:跳题——进度行 skipped 追加(幂等:已跳过不重复追加),不判定
 *  不记录(BR-10);已完成轮拒绝;题目不在库拒绝。 */
export async function skipQuestion(
  userId: string,
  input: PracticeSkipInput,
): Promise<void> {
  // TODO(plan_and_implement): skipped 追加(幂等)+ 落库
  void userId;
  void input;
  throw new Error("NOT_IMPLEMENTED");
}
