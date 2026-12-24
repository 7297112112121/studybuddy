/**
 * /classroom 薄壳(仓库薄壳惯例,与 /calendar、/workbench 同形态):零业务
 * 逻辑、零服务端数据读,UI 与数据全部下沉客户端组合层(feature/classroom)
 * 与 store;守卫继承 (app)/layout 客户端会话守卫。
 *
 * instant=false 即时导航豁免:装载态由客户端 store 驱动,静态预渲染无法过
 * cacheComponents 即时导航校验(instant 为 route segment config,须在
 * Server Component 模块声明,故置于本薄壳而非客户端组合层)。
 */
import {
  ClassroomPageClient,
  type ClassroomPageParams,
} from "@/feature/classroom";

export const instant = false;

export default async function ClassroomPage({
  searchParams,
}: {
  searchParams: Promise<ClassroomPageParams>;
}) {
  const params = await searchParams;
  return <ClassroomPageClient params={params} />;
}
