import { ApiError, API_ERROR } from "@/config/error";

/** 批改逐点条目(域内形,wire 形在 validation;解析归一后进本域)。 */
export type GradingPoint = {
  answered: boolean;
  pointText: string;
  comment: string;
};

/** 作用:批改点列规整(变异测试主对象之一)——过滤空要点/空点评条目、
 *  重复要点去重,保序输出;批改通道输出不信任,入列前归一。
 */
export function normalizeGradingPoints(
  points: readonly GradingPoint[],
): GradingPoint[] {
  const seen = new Set<string>();
  const normalized: GradingPoint[] = [];
  for (const point of points) {
    if (
      point.pointText.trim().length === 0 ||
      point.comment.trim().length === 0
    ) {
      continue;
    }
    if (seen.has(point.pointText)) {
      continue;
    }
    seen.add(point.pointText);
    normalized.push(point);
  }
  return normalized;
}

/** 作用:三值判定推导(变异测试主对象)——按规整后点列推导:全部答上=
 *  correct,部分答上=partial,全部未答上=wrong;空点列抛 INVALID_INPUT
 *  (防御:无要点题不可批改,proposal BR-03)。
 */
export function deriveShortAnswerVerdict(
  points: readonly GradingPoint[],
): "correct" | "partial" | "wrong" {
  if (points.length === 0) {
    throw new ApiError(API_ERROR.INVALID_INPUT);
  }
  const answeredCount = points.filter((point) => point.answered).length;
  if (answeredCount === points.length) {
    return "correct";
  }
  return answeredCount > 0 ? "partial" : "wrong";
}
