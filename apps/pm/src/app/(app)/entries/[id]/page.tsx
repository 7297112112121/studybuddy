/**
 * /entries/[id] 编辑页薄壳:零业务逻辑,详情与保存编排下沉
 * EntryEditorClient(组件实装)。
 */
import { EntryEditorClient } from "@/feature/content";

export const instant = false;

export default async function EntryEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <EntryEditorClient entryId={id} />;
}
