import Link from "next/link";

// すべての画面の上部に出す共通ヘッダー（docs/screens.md の「共通」）。
// 完了報告・検索は、画面ができた順に追加する
export default function Header() {
  return (
    <header className="flex items-center justify-between border-b px-8 py-3">
      <span className="font-bold">タスク管理</span>
      <nav className="flex gap-6">
        <Link href="/" className="hover:underline">
          今日
        </Link>
        <Link href="/tasks" className="hover:underline">
          タスク一覧
        </Link>
        <Link href="/settings" className="hover:underline">
          設定
        </Link>
      </nav>
    </header>
  );
}
