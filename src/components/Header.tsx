import Link from "next/link";

// すべての画面の上部に出す共通ヘッダー（docs/screens.md の「共通」）。
// 検索は、画面ができたら追加する（進捗報告は M6 で追加した）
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
        <Link href="/report" className="hover:underline">
          進捗報告
        </Link>
        <Link href="/settings" className="hover:underline">
          設定
        </Link>
      </nav>
    </header>
  );
}
