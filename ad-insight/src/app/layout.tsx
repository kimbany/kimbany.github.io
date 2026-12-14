import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AD INSIGHT — 네이버 광고 · 스마트스토어 분석",
  description: "내부용 광고 · 매출 · 수익성 분석",
  robots: { index: false, follow: false },
};

const themeScript = `try{if(localStorage.getItem('adi-theme')==='dark')document.documentElement.classList.add('dark')}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <head>
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen text-[14px]">{children}</body>
    </html>
  );
}
