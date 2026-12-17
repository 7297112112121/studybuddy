/**
 * /practice 薄壳:零业务逻辑、零服务端数据读,仅透传路由参数(subject/
 * chapter)给客户端组合层;守卫继承 (app)/layout 客户端会话守卫。
 */
import { PracticePageClient } from "@/feature/practice";

export const instant = false;

type PracticePageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function PracticePage({
  searchParams,
}: PracticePageProps) {
  const params = await searchParams;
  return (
    <PracticePageClient
      subject={typeof params.subject === "string" ? params.subject : undefined}
      chapter={typeof params.chapter === "string" ? params.chapter : undefined}
    />
  );
}
