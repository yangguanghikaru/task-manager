import { useState } from "react";

/**
 * 設定画面の送信の処理（追加フォームと、ステータスのボタンで共通。S2 の TaskForm の handleSubmit と同じ形）。
 * save は、保存できたら true を返す。失敗したら error に文を入れて false を返す。
 * defaultError は、API がエラーの文を返さないときと、サーバーにつながらないときに出す。
 */
export function useSaveRequest(
  method: "POST" | "PATCH",
  url: string,
  defaultError: string,
) {
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false); // 送っている間だけ true

  async function save(payload: Record<string, unknown>): Promise<boolean> {
    if (submitting) return false; // 送っている間の2回目（Enter など）は無視する
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const result = await res.json();
        setError(result.error ?? defaultError);
        return false;
      }
      return true;
    } catch {
      // サーバーにつながらないときなど（fetch が例外を投げる）
      setError(defaultError);
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  return { save, error, submitting };
}
