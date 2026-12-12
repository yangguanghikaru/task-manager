import Link from "next/link";
import { Suspense } from "react";
import { NAV_LINKS } from "@/lib/nav";
import NavLinks from "./NavLinks";
import SearchBox from "./SearchBox";

// すべての画面の上部に出す共通ヘッダー（docs/screens.md の「共通」）。
// ナビゲーションの右に検索ボックスを置く（進捗報告は M6、検索は M5 で追加した）
export default function Header() {
  return (
    <header className="flex items-center justify-between border-b px-8 py-3">
      <span className="font-bold">タスク管理</span>
      <div className="flex items-center gap-6">
        <nav className="flex gap-6">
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
        {/* SearchBox は useSearchParams・usePathname を使うので <Suspense> で囲む（囲まないと、静的に作るページの
            build が失敗する）。fallback は同じ見た目の空の入力欄で、初めの HTML に出て、読み込みのあと SearchBox に替わる */}
        <Suspense
          fallback={
            <input
              type="search"
              placeholder="検索"
              aria-label="検索"
              className="rounded border px-2 py-1 text-sm"
            />
          }
        >
          <SearchBox />
        </Suspense>
      </div>
    </header>
  );
}
