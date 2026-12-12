// ヘッダーのナビゲーションのリンク（docs/screens.md の「共通」）。並びは画面に出す順。
// NavLinks（クライアントの部品）と Header の Suspense の fallback（サーバーの部品）の両方から使うので、
// このファイルには "use client" を付けない
export const NAV_LINKS = [
  { href: "/", label: "今日" },
  { href: "/tasks", label: "タスク一覧" },
  { href: "/report", label: "進捗報告" },
  { href: "/settings", label: "設定" },
] as const;

/**
 * 今の画面（pathname）で、リンク（href）を強調するか。
 * "/"（今日）は pathname が "/" のときだけ。ほかは同じ道か、その下の道（/tasks に対する /tasks/22 など）のとき。
 * "/tasksx" のように名前の前だけが同じ道は、別の画面として扱う
 */
export function isActiveNav(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}
