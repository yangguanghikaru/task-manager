"use client";

import { useRef, useState, type FormEvent } from "react";
import type { TaskKindValue } from "@/lib/labels";
import { isRecordBodyBlank, recordTemplateFor } from "@/lib/record-template";
import { sendRequest } from "@/lib/request";
import RecordBodyEditor from "./RecordBodyEditor";
import type { RecordRow } from "../record-types";

const DEFAULT_ERROR = "保存に失敗しました";

/**
 * 対応記録を追加する送信の処理。S6 の useSaveRequest と同じ形（エラー文）。
 * useSaveRequest は true / false だけを返すが、ここでは作った記録を一覧に足すため、返事の中身を返す。
 * 送っている間の2回目は、state ではなく ref で止める（S2 の TaskForm と同じ。記録が2件できるのを防ぐ）。
 * 注意：返事の型（RecordRow）は、sendRequest に渡すところだけでつける（API の返す項目を変えたら、sendRequest に渡す型も合わせて直す）
 */
function useAddRecord(taskId: number) {
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false); // 送っている間だけ true（表示に使う）
  const submittingRef = useRef(false); // 同じく送っている間だけ true（2回目を止める判定に使う）

  async function add(body: string): Promise<RecordRow | null> {
    // 送っている間の2回目は無視する。
    // state（submitting）は、同じ tick の2回目の呼び出しではまだ false のまま（再描画の前なので）で間に合わないので、ref で止める
    if (submittingRef.current) return null;
    setError("");
    // ここまでに await はないので、1回目の呼び出しは、2回目より先にここで ref を true にする
    submittingRef.current = true;
    setSubmitting(true);
    // sendRequest は例外を投げない（失敗も結果で返す）ので、try/finally なしで必ず ref を戻す行に来る
    const result = await sendRequest<RecordRow>(
      `/api/tasks/${taskId}/records`,
      {
        method: "POST",
        // 本文は入力のまま送る（trim しない。Markdown の先頭の字下げに意味があるため）
        body: { body },
        defaultError: DEFAULT_ERROR,
      },
    );
    submittingRef.current = false;
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error);
      return null;
    }
    // 成功でも返事がない（204）と、作った記録が分からないので失敗にする（今の API は 201 で記録を返すので、起きない）
    if (result.data === null) {
      setError(DEFAULT_ERROR);
      return null;
    }
    return result.data;
  }

  return { add, error, submitting };
}

// 対応記録の追加フォーム（S3 だけで使う）。入力欄の初期値は、タスクの種類の型（修正なら見出し4つ）
export default function RecordForm({
  taskId,
  kind,
  onAdded,
}: {
  taskId: number;
  kind: TaskKindValue;
  onAdded: (record: RecordRow) => void;
}) {
  const { add, error, submitting } = useAddRecord(taskId);
  const template = recordTemplateFor(kind);
  const [body, setBody] = useState(template);
  const [preview, setPreview] = useState(false);

  // 型のまま、または空のときは保存できない（型のまま、うっかり保存するのを防ぐため。isRecordBodyBlank のコメント）
  const blank = isRecordBodyBlank(body, kind);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (blank) return;
    const record = await add(body);
    // 失敗したら、入力欄はそのまま（エラー文は useAddRecord が出す）
    if (record === null) return;

    onAdded(record);
    setBody(template);
    setPreview(false);
  }

  return (
    <form onSubmit={handleSubmit} className="mb-6 max-w-3xl">
      <RecordBodyEditor
        kind={kind}
        body={body}
        onBodyChange={setBody}
        preview={preview}
        onPreviewChange={setPreview}
      />

      <button
        type="submit"
        disabled={blank || submitting}
        className="mt-2 rounded bg-blue-600 px-4 py-1 text-white disabled:opacity-50"
      >
        {submitting ? "保存中…" : "保存"}
      </button>

      {error && <p className="mt-2 text-red-500">{error}</p>}
    </form>
  );
}
