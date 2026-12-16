/**
 * 全站背景配置段(服务端流式动态段):每次请求动态读取(下次打开生效),
 * 读取失败按出厂回退呈现,不因配置链路故障阻塞页面渲染;connection()
 * 使预渲染在此停止——数据库查询非框架感知的请求时 API,不显式声明则
 * 配置值会被烘焙进静态预渲染产物,切换不再生效。
 */
import { connection } from "next/server";

import AppBackground from "@/components/AppBackground";
import { getSiteBackgroundConfig } from "@/feature/site-background/application/usecases/queries";
import { resolveSiteBackgroundConfig } from "@/feature/site-background/domain/site-background";

export default async function SiteBackgroundLayer() {
  await connection();
  const background = await getSiteBackgroundConfig().catch(() =>
    resolveSiteBackgroundConfig(null),
  );
  return (
    <AppBackground
      candidate={background.candidate}
      animationEnabled={background.animationEnabled}
    />
  );
}
