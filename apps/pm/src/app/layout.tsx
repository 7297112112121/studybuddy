import "./globals.css";

/** PM 应用根布局:单语言 zh-CN(不引 i18n,D-12),无全局 Provider。 */
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
