"use client";

import { useState } from "react";
import Markdown from "@/components/Markdown";
import { formatDateTimeJa } from "@/lib/date";
import type { TaskKindValue } from "@/lib/labels";
import {
  hideEmptyTemplateSections,
  isRecordBodyBlank,
} from "@/lib/record-template";
import type { RecordRow } from "../record-types";
import RecordBodyEditor from "./RecordBodyEditor";
import RecordDeleteButton from "./RecordDeleteButton";

const UPDATE_DEFAULT_ERROR = "保存に失敗しました";

type UpdateResult =
  | { ok: true; record: RecordRow }
  | { ok: false; notFound: true }
  | { ok: false; notFound: false; error: string };

/**
 * 対応記録の本文を編集する送信の処理（PATCH /api/records/[id]）。
 * 注意：res.json() の結果に型をつけるのは、この関数の中だけにする（API の返す項目を変えたら、型も合わせて直す）
 */
async function updateRecord(id: number, body: string): Promise<UpdateResult> {
  try {
    const res = await fetch(`/api/records/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      // 本文は入力のまま送る（trim しない。追加と同じ）
      body: JSON.stringify({ body }),
    });
    if (res.status === 404) return { ok: false, notFound: true };
    if (!res.ok) {
      const result: { error?: string } = await res.json();
      return {
        ok: false,
        notFound: false,
        error: result.error ?? UPDATE_DEFAULT_ERROR,
      };
    }
    const record: RecordRow = await res.json();
    return { ok: true, record };
  } catch {
    // サーバーにつながらないときなど（fetch が例外を投げる）。返事が JSON でないときも、ここに来る
    return { ok: false, notFound: false, error: UPDATE_DEFAULT_ERROR };
  }
}

// 対応記録の1件。編集の状態と、削除に失敗したときのエラー文は、記録ごとに持つ（何件でも同時に編集できる）
export default function RecordItem({
  record,
  kind,
  today,
  onUpdated,
  onDeleted,
}: {
  record: RecordRow;
  kind: TaskKindValue;
  today: string;
  onUpdated: (record: RecordRow) => void;
  onDeleted: () => void;
}) {
  const [deleteError, setDeleteError] = useState("");
  // 編集中だけ、入力欄の本文を持つ（null なら表示中）
  const [draft, setDraft] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false); // 送っている間だけ true
  const [saveError, setSaveError] = useState("");

  function startEdit() {
    // 入力欄の初期値は、保存した本文そのまま（型には戻さない）
    setDraft(record.body);
    setPreview(false);
    setSaveError("");
  }

  async function handleSave() {
    // 型のまま、または空のときは保存できない（追加と同じ判定）
    if (draft === null || saving || isRecordBodyBlank(draft, kind)) return;
    setSaveError("");
    setSaving(true);
    const result = await updateRecord(record.id, draft);
    setSaving(false);
    if (result.ok) {
      setDraft(null);
      onUpdated(result.record);
    } else if (result.notFound) {
      // もうない記録は、一覧から外す（削除の 404 と同じ）
      onDeleted();
    } else {
      // 失敗したら、入力欄はそのまま
      setSaveError(result.error);
    }
  }

  return (
    <li className="mb-4 rounded border p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-sm text-gray-500">
          {formatDateTimeJa(record.createdAt, today)}
          {record.editedAt !== null && (
            <span className="ml-2">
              （編集 {formatDateTimeJa(record.editedAt, today)}）
            </span>
          )}
        </p>
        {/* 編集中は「編集」「削除」を出さない */}
        {draft === null && (
          <div className="flex gap-3">
            <button
              type="button"
              onClick={startEdit}
              className="text-sm text-blue-600"
            >
              編集
            </button>
            <RecordDeleteButton
              recordId={record.id}
              onDeleted={onDeleted}
              onError={setDeleteError}
            />
          </div>
        )}
      </div>

      {draft === null ? (
        // 修正の型で書かなかった見出しは、表示だけ隠す（保存した本文は変えない）
        <Markdown>{hideEmptyTemplateSections(record.body, kind)}</Markdown>
      ) : (
        <div>
          <RecordBodyEditor
            kind={kind}
            body={draft}
            onBodyChange={setDraft}
            preview={preview}
            onPreviewChange={setPreview}
          />
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || isRecordBodyBlank(draft, kind)}
              className="rounded bg-blue-600 px-4 py-1 text-white disabled:opacity-50"
            >
              {saving ? "保存中…" : "保存"}
            </button>
            {/* キャンセルは確認なしで表示に戻す。送っている間は押せない */}
            <button
              type="button"
              onClick={() => setDraft(null)}
              disabled={saving}
              className="rounded border px-4 py-1 disabled:opacity-50"
            >
              キャンセル
            </button>
          </div>
          {saveError && <p className="mt-2 text-red-500">{saveError}</p>}
        </div>
      )}

      {deleteError && <p className="mt-2 text-red-500">{deleteError}</p>}
    </li>
  );
}
