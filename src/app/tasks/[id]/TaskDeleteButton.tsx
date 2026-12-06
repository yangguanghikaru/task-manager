"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const DEFAULT_ERROR = "削除に失敗しました";

/**
 * タスクの削除ボタン（S3 だけで使う）。押したら確認してから DELETE /api/tasks/[id] を送る。
 * - 204（消せた）と 404（もうない）は、どちらもこの画面に残る意味がないので、そのタスクのプロジェクトの一覧（S2）へ移る
 * - それ以外の失敗は、API のエラー文（なければ DEFAULT_ERROR）を、ボタンの右に出す
 * 注意：res.json() の結果に型をつけるのは、この部品の中だけにする（API の返す項目を変えたら、ここも合わせて直す）
 */
export default function TaskDeleteButton({
  taskId,
  projectId,
}: {
  taskId: number;
  projectId: number;
}) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false); // 送っている間（と、移る間）だけ true
  const [error, setError] = useState("");

  async function handleClick() {
    if (deleting) return; // 送っている間の2回目は無視する
    if (
      !window.confirm(
        "このタスクを削除しますか？対応記録も消え、元に戻せません",
      )
    ) {
      return;
    }

    setError("");
    setDeleting(true);
    try {
      const res = await fetch(`/api/tasks/${taskId}`, { method: "DELETE" });
      if (res.status === 204 || res.status === 404) {
        // 移り終わるまで押せないままにするので、deleting は戻さない
        router.push(`/tasks?project=${projectId}`);
        return;
      }
      const result: { error?: string } = await res.json();
      setError(result.error ?? DEFAULT_ERROR);
    } catch {
      // サーバーにつながらないときなど（fetch が例外を投げる）。返事が JSON でないときも、ここに来る
      setError(DEFAULT_ERROR);
    }
    setDeleting(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        disabled={deleting}
        className="rounded border px-4 py-1 text-red-600 disabled:opacity-50"
      >
        {deleting ? "削除中…" : "削除"}
      </button>
      {error && <span className="text-red-500">{error}</span>}
    </>
  );
}
