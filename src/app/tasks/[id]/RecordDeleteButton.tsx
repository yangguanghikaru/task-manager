"use client";

import { useState } from "react";

const DEFAULT_ERROR = "削除に失敗しました";

/**
 * 対応記録の削除ボタン（S3 だけで使う）。押したら確認してから DELETE /api/records/[id] を送る。
 * - 204（消せた）と 404（もうない）は、どちらも一覧から外してよいので onDeleted を呼ぶ
 * - それ以外の失敗は、API のエラー文（なければ DEFAULT_ERROR）を onError に渡す。エラー文は、記録の下に親が出す
 * 注意：res.json() の結果に型をつけるのは、この部品の中だけにする（API の返す項目を変えたら、ここも合わせて直す）
 */
export default function RecordDeleteButton({
  recordId,
  onDeleted,
  onError,
}: {
  recordId: number;
  onDeleted: () => void;
  onError: (message: string) => void;
}) {
  const [deleting, setDeleting] = useState(false); // 送っている間だけ true

  async function handleClick() {
    if (deleting) return; // 送っている間の2回目は無視する
    if (!window.confirm("この記録を削除しますか？元に戻せません")) return;

    onError("");
    setDeleting(true);
    try {
      const res = await fetch(`/api/records/${recordId}`, { method: "DELETE" });
      if (res.status === 204 || res.status === 404) {
        onDeleted();
        return;
      }
      const result: { error?: string } = await res.json();
      onError(result.error ?? DEFAULT_ERROR);
    } catch {
      // サーバーにつながらないときなど（fetch が例外を投げる）。返事が JSON でないときも、ここに来る
      onError(DEFAULT_ERROR);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={deleting}
      className="text-sm text-red-600 disabled:opacity-50"
    >
      {deleting ? "削除中…" : "削除"}
    </button>
  );
}
