"use client";

import { useState } from "react";
import { sendRequest } from "@/lib/request";

const DEFAULT_ERROR = "削除に失敗しました";

/**
 * 対応記録の削除ボタン（S3 だけで使う）。押したら確認してから DELETE /api/records/[id] を送る。
 * - 204（消せた）と 404（もうない）は、どちらも一覧から外してよいので onDeleted を呼ぶ
 * - それ以外の失敗は、API のエラー文（なければ DEFAULT_ERROR）を onError に渡す。エラー文は、記録の下に親が出す
 * 注意：返事を読むのは sendRequest に任せる。DELETE の成功の返事は使わないので、sendRequest に型は渡さない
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
    const result = await sendRequest(`/api/records/${recordId}`, {
      method: "DELETE",
      defaultError: DEFAULT_ERROR,
    });
    // 消せた（204）と、もうない（404）は、どちらも一覧から外す
    if (result.ok || result.status === 404) {
      onDeleted();
    } else {
      // API のエラー文。なければ DEFAULT_ERROR（サーバーにつながらないときも）
      onError(result.error);
    }
    setDeleting(false);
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
