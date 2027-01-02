"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActiveNav, NAV_LINKS } from "@/lib/nav";

// ヘッダーのナビゲーション。今の画面のリンクを強調の色にし、aria-current="page" を付ける。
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
            className="text-accent"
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
