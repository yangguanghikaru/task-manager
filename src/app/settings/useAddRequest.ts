import { useState } from "react";

const ADD_ERROR = "追加に失敗しました";

/**
 * 追加フォームの送信の処理（プロジェクトと人で共通。S2 の TaskForm の handleSubmit と同じ形）。
 * add は、追加できたら true を返す。失敗したら error に文を入れて false を返す。
 */
export function useAddRequest(url: string) {
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false); // 追加を送っている間だけ true

  async function add(payload: Record<string, unknown>): Promise<boolean> {
    if (submitting) return false; // 送っている間の2回目（Enter など）は無視する
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const result = await res.json();
        setError(result.error ?? ADD_ERROR);
        return false;
      }
      return true;
    } catch {
      // サーバーにつながらないときなど（fetch が例外を投げる）
      setError(ADD_ERROR);
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  return { add, error, submitting };
}
