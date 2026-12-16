import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";

import AppBackground from "@/components/AppBackground";
import { getSiteBackgroundConfig } from "@/feature/site-background/application/usecases/queries";
import { resolveSiteBackgroundConfig } from "@/feature/site-background/domain/site-background";
import "./globals.css";

// Stryker disable next-line ObjectLiteral:next/font 编译期静态求值,配置运行时不可达
const geistSans = Geist({
  // Stryker disable next-line StringLiteral:同上
  variable: "--font-geist-sans",
  // Stryker disable next-line ArrayDeclaration:同上
  // Stryker disable next-line StringLiteral:同上
  subsets: ["latin"],
});

// Stryker disable next-line ObjectLiteral:同上
const geistMono = Geist_Mono({
  // Stryker disable next-line StringLiteral:同上
  variable: "--font-geist-mono",
  // Stryker disable next-line ArrayDeclaration:同上
  // Stryker disable next-line StringLiteral:同上
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "AI 学业陪伴",
  description: "你的规划、任务和情绪,都在一个账号里。",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // next-intl（ADR-0010）：请求级配置来自 src/share/i18n/request.ts（固定 zh-CN、
  // 零动态 API），经 Provider 供客户端组件 useTranslations("auth") 消费；
  // getMessages() 因此可纳入静态预渲染（根布局无 instant 豁免）。
  const messages = await getMessages();
  // 全站背景配置读取:每次请求动态读取(下次打开生效),读取失败按出厂
  // 回退呈现,不因配置链路故障阻塞页面渲染
  const background = await getSiteBackgroundConfig().catch(() =>
    resolveSiteBackgroundConfig(null),
  );

  return (
    <html
      lang="zh-CN"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {/* 全站背景统一承载(fixed -z-10 装饰层,aria-hidden,不拦截指针;
            AXY-48:按候选标识挂接候选变体,默认候选见 src/config/background;
            背景全站挂载出处见 ADR-0027 补录条目) */}
        <AppBackground
          candidate={background.candidate}
          animationEnabled={background.animationEnabled}
        />
        <NextIntlClientProvider messages={messages}>
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
