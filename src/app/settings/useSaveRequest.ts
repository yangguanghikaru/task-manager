import { useRef, useState } from "react";
import { sendRequest } from "@/lib/request";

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
  const [submitting, setSubmitting] = useState(false); // 送っている間だけ true（表示に使う）
  const submittingRef = useRef(false); // 同じく送っている間だけ true（2回目を止める判定に使う）

  async function save(payload: Record<string, unknown>): Promise<boolean> {
    // 送っている間の2回目（Enter など）は無視する。
    // state（submitting）は、同じ tick の2回目の呼び出しではまだ false のまま（再描画の前なので）で間に合わないので、ref で止める
    if (submittingRef.current) return false;
    setError("");
    submittingRef.current = true;
    setSubmitting(true);
    // 返事の中身は使わないので、型は unknown のまま。
    // 失敗のエラー文（API の文か defaultError）は sendRequest が決める。サーバーにつながらないときも同じ
    const result = await sendRequest<unknown>(url, {
      method,
      body: payload,
      defaultError,
    });
    submittingRef.current = false;
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error);
      return false;
    }
    return true;
  }

  return { save, error, submitting };
}
