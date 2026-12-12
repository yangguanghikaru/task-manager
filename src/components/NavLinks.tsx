"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActiveNav, NAV_LINKS } from "@/lib/nav";

// ヘッダーのナビゲーション。今の画面のリンクを太字と下線で強調し、aria-current="page" を付ける。
// usePathname を使うので、Header で <Suspense> に囲む（fallback は強調なしの同じリンク）
export default function NavLinks() {
  const pathname = usePathname();
  return (
    <>
      {NAV_LINKS.map(({ href, label }) =>
        isActiveNav(pathname, href) ? (
          <Link
            key={href}
            href={href}
            aria-current="page"
            className="font-bold underline"
          >
            {label}
          </Link>
        ) : (
          <Link key={href} href={href} className="hover:underline">
            {label}
          </Link>
        ),
      )}
    </>
  );
}
