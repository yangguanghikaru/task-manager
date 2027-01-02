import type { Metadata } from "next";
import { Kaisei_Opti, Zen_Kaku_Gothic_New } from "next/font/google";
import "./globals.css";
import BackgroundWaves from "@/components/BackgroundWaves";
import Header from "@/components/Header";

// 書体（docs/screens.md の「共通」）。subsets は「先に読み込む（preload する）文字の範囲」の指定で、
// この2つの書体の型には日本語がない（latin など3つだけ）。preload を切って subsets を省く。
// 日本語の字形は細かいファイルに分かれていて、画面で使う文字の分だけをブラウザーが読み込む
const kaiseiOpti = Kaisei_Opti({
  variable: "--font-kaisei-opti",
  weight: "700",
  preload: false,
});

const zenKakuGothicNew = Zen_Kaku_Gothic_New({
  variable: "--font-zen-kaku-gothic-new",
  weight: ["400", "700"],
  preload: false,
});

export const metadata: Metadata = {
  title: "タスク管理",
  description:
    "自分の作業と、人に依頼したタスクの確認を、今日やることを中心に管理するアプリ",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ja"
      className={`${kaiseiOpti.variable} ${zenKakuGothicNew.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <BackgroundWaves />
        <Header />
        {children}
      </body>
    </html>
  );
}
