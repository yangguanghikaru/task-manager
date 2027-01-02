import Link from "next/link";
import { Suspense } from "react";
import { NAV_LINKS } from "@/lib/nav";
import NavLinks from "./NavLinks";
import NavWave from "./NavWave";
import SearchBox from "./SearchBox";

// すべての画面の上部に出す共通ヘッダー（docs/screens.md の「共通」）。
// PC は左にアプリ名、中央にナビゲーション、右に検索ボックス。両端の列を同じ幅（1fr）にして、中央にそろえる。
// スマホ（幅 768px 未満）は、1段目にアプリ名と検索ボックス、2段目にナビゲーション（order-last で下げる）
export default function Header() {
  return (
    <header>
      <div className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-3 px-4 pt-4 whitespace-nowrap md:grid-cols-[1fr_auto_1fr] md:px-8">
        <span className="font-heading text-xl font-bold">タスク管理</span>
        <nav className="order-last col-span-2 flex gap-6 justify-self-start md:order-none md:col-span-1">
          {/* NavLinks は usePathname を使い、/tasks/[id] のように build の時点で道が決まらない画面では suspend する
              ので、<Suspense> で囲む（囲まないと build が失敗する。検索ボックスと同じ）。
              fallback は強調なしの同じリンクで、初めの HTML に出て、読み込みのあと NavLinks に替わる */}
          <Suspense
            fallback={NAV_LINKS.map(({ href, label }) => (
              <Link key={href} href={href} className="hover:underline">
                {label}
              </Link>
            ))}
          >
            <NavLinks />
          </Suspense>
        </nav>
        <div className="md:justify-self-end">
          {/* SearchBox は useSearchParams・usePathname を使うので <Suspense> で囲む（囲まないと、静的に作るページの
              build が失敗する）。fallback は同じ見た目の空の入力欄で、初めの HTML に出て、読み込みのあと SearchBox に替わる */}
          <Suspense
            fallback={
              <input
                type="search"
                placeholder="検索"
                aria-label="検索"
                className="w-full border bg-field px-2 py-1 text-base text-foreground md:w-48 md:text-sm"
              />
            }
          >
            <SearchBox />
          </Suspense>
        </div>
      </div>
      {/* NavWave も usePathname を使う。fallback は同じ高さの空き（あとから下の画面がずれないように） */}
      <Suspense fallback={<div className="h-10" />}>
        <NavWave />
      </Suspense>
    </header>
  );
}
