"use client";

import { useState, type FormEvent } from "react";
import Markdown from "@/components/Markdown";
import type { TaskKindValue } from "@/lib/labels";
import {
  hideEmptyTemplateSections,
  isRecordBodyBlank,
  recordTemplateFor,
} from "@/lib/record-template";
import type { RecordRow } from "./TaskDetailView";

const DEFAULT_ERROR = "保存に失敗しました";

/**
 * 対応記録を追加する送信の処理。S6 の useSaveRequest と同じ形（送信中の扱い、エラー文）。
 * useSaveRequest は true / false だけを返すが、ここでは作った記録を一覧に足すため、返事の中身を返す。
 * 注意：res.json() の結果に型をつけるのは、この関数の中だけにする（API の返す項目を変えたら、型も合わせて直す）
 */
function useAddRecord(taskId: number) {
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false); // 送っている間だけ true

  async function add(body: string): Promise<RecordRow | null> {
    if (submitting) return null; // 送っている間の2回目は無視する
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch(`/api/tasks/${taskId}/records`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // 本文は入力のまま送る（trim しない。Markdown の先頭の字下げに意味があるため）
        body: JSON.stringify({ body }),
      });
      if (!res.ok) {
        const result = await res.json();
        setError(result.error ?? DEFAULT_ERROR);
        return null;
      }
      const record: RecordRow = await res.json();
      return record;
    } catch {
      // サーバーにつながらないときなど（fetch が例外を投げる）。返事が JSON でないときも、ここに来る
      setError(DEFAULT_ERROR);
      return null;
    } finally {
      setSubmitting(false);
    }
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
      <div className="mb-2 flex gap-2" role="group" aria-label="表示の切り替え">
        <ModeButton
          label="書く"
          selected={!preview}
          onClick={() => setPreview(false)}
        />
        <ModeButton
          label="プレビュー"
          selected={preview}
          onClick={() => setPreview(true)}
        />
      </div>

      {preview ? (
        <div className="min-h-60 rounded border p-3">
          {/* 一覧と同じく、書かなかった型の見出しは隠す（入力欄の中身と、送る本文は変えない） */}
          <Markdown>{hideEmptyTemplateSections(body, kind)}</Markdown>
        </div>
      ) : (
        <textarea
          aria-label="対応記録の本文"
          rows={10}
          className="w-full rounded border bg-white px-2 py-1 font-mono text-black"
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
      )}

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

// 「書く／プレビュー」の切り替えボタン
function ModeButton({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`rounded border px-3 py-1 text-sm ${selected ? "bg-blue-600 text-white" : ""}`}
    >
      {label}
    </button>
  );
}
