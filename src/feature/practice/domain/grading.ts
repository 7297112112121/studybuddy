/** 批改逐点条目(域内形,wire 形在 validation;解析归一后进本域)。 */
export type GradingPoint = {
  answered: boolean;
  pointText: string;
  comment: string;
};

/** 作用:批改点列规整(变异测试主对象之一)——过滤空要点/空点评条目、
 *  重复要点去重,保序输出;批改通道输出不信任,入列前归一。
 *  TODO(AXY-46):实现归一逻辑(plan_and_implement)。
 */
export function normalizeGradingPoints(
  points: readonly GradingPoint[],
): GradingPoint[] {
  void points;
  throw new Error("NOT_IMPLEMENTED");
}

/** 作用:三值判定推导(变异测试主对象)——按规整后点列推导:全部答上=
 *  correct,部分答上=partial,全部未答上=wrong;空点列抛 INVALID_INPUT
 *  (防御:无要点题不可批改,proposal BR-03)。
 *  TODO(AXY-46):实现推导逻辑(plan_and_implement)。
 */
export function deriveShortAnswerVerdict(
  points: readonly GradingPoint[],
): "correct" | "partial" | "wrong" {
  void points;
  throw new Error("NOT_IMPLEMENTED");
}
