/** 职位域读路径查询;产出形状对齐响应契约(positionViewSchema)。 */
import { desc, eq } from "drizzle-orm";
import type { InferSelectModel } from "drizzle-orm";

import { db } from "@/common/db";
import { position } from "@/db/schema";
import type { PositionView } from "@/feature/position/validation";

type PositionRow = InferSelectModel<typeof position>;

/** 职位行 → 管理视图投影(日期折 ISO 字符串)。 */
export function rowToView(row: PositionRow): PositionView {
  return {
    id: row.id,
    name: row.name,
    basePrompt: row.basePrompt,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** 读职位全量清单(管理端职位区),创建时间降序。 */
export async function listPositions(): Promise<PositionView[]> {
  const rows = await db
    .select()
    .from(position)
    .orderBy(desc(position.createdAt));
  return rows.map(rowToView);
}

/** 按主键取职位行,未命中回 undefined。 */
export async function findPositionById(
  id: string,
): Promise<PositionRow | undefined> {
  const [row] = await db
    .select()
    .from(position)
    .where(eq(position.id, id))
    .limit(1);
  return row;
}
