/** 职位域读路径查询;产出形状对齐响应契约(positionViewSchema)。 */
import type { InferSelectModel } from "drizzle-orm";

import type { position } from "@/db/schema";
import type { PositionView } from "@/validation/admin";

type PositionRow = InferSelectModel<typeof position>;

/** 职位行 → 管理视图投影(日期折 ISO 字符串)。 */
export function rowToView(row: PositionRow): PositionView {
  throw new Error(`TODO 待实现:投影(${row.id})`);
}

/** 读职位全量清单(管理端职位区),创建时间降序。 */
export async function listPositions(): Promise<PositionView[]> {
  throw new Error("TODO 待实现:全量清单查询");
}

/** 按主键取职位行,未命中回 undefined。 */
export async function findPositionById(
  id: string,
): Promise<PositionRow | undefined> {
  throw new Error(`TODO 待实现:主键查询(${id})`);
}
