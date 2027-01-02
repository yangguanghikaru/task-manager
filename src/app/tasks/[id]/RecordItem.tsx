"use client";

import { useRef, useState } from "react";
import Markdown from "@/components/Markdown";
import RecordDateTime from "@/components/RecordDateTime";
import type { TaskKindValue } from "@/lib/labels";
import {
  hideEmptyTemplateSections,
  isRecordBodyBlank,
} from "@/lib/record-template";
import { sendRequest } from "@/lib/request";
import type { AttachmentRow, RecordRow } from "../record-types";
import AttachmentUploadButton from "./AttachmentUploadButton";
import RecordAttachments from "./RecordAttachments";
import RecordBodyEditor from "./RecordBodyEditor";
import RecordDeleteButton from "./RecordDeleteButton";

const UPDATE_DEFAULT_ERROR = "保存に失敗しました";

type UpdateResult =
  | { ok: true; record: RecordRow }
  | { ok: false; notFound: true }
  | { ok: false; notFound: false; error: string };

/**
 * 対応記録の本文を編集する送信の処理（PATCH /api/records/[id]）。
 * 注意：返事の型（RecordRow）は、sendRequest に渡すところだけでつける（API の返す項目を変えたら、sendRequest に渡す型も合わせて直す）
 */
async function updateRecord(id: number, body: string): Promise<UpdateResult> {
  const result = await sendRequest<RecordRow>(`/api/records/${id}`, {
    method: "PATCH",
    // 本文は入力のまま送る（trim しない。追加と同じ）
    body: { body },
    defaultError: UPDATE_DEFAULT_ERROR,
  });
  if (result.ok) {
    // 成功でも返事がない（204）と、記録を置き換えられないので失敗にする（今の API は 200 で記録を返すので、起きない）
    if (result.data === null) {
      return { ok: false, notFound: false, error: UPDATE_DEFAULT_ERROR };
    }
    return { ok: true, record: result.data };
  }
  if (result.status === 404) return { ok: false, notFound: true };
  return { ok: false, notFound: false, error: result.error };
}

// 対応記録の1件。編集の状態と、削除・添付に失敗したときのエラー文は、記録ごとに持つ（何件でも同時に編集できる）
export default function RecordItem({
  record,
  kind,
  today,
  onUpdated,
  onAttachmentsAdded,
  onAttachmentDeleted,
  onDeleted,
}: {
  record: RecordRow;
  kind: TaskKindValue;
  today: string;
  onUpdated: (record: RecordRow) => void;
  // 添付した分だけを渡す。記録への足し方は親が決める（本文は親の今の state を使う）
  onAttachmentsAdded: (attachments: AttachmentRow[]) => void;
  // 消した（またはもうない）添付の id を渡す。記録からの外し方は親が決める
  onAttachmentDeleted: (attachmentId: number) => void;
  onDeleted: () => void;
}) {
  const [deleteError, setDeleteError] = useState("");
  const [attachError, setAttachError] = useState("");
  // 編集中だけ、入力欄の本文を持つ（null なら表示中）
  const [draft, setDraft] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false); // 送っている間だけ true（表示に使う）
  const savingRef = useRef(false); // 同じく送っている間だけ true（2回目を止める判定に使う。S2 の TaskForm と同じ）
  const [saveError, setSaveError] = useState("");

  function startEdit() {
    // 入力欄の初期値は、保存した本文そのまま（型には戻さない）
    setDraft(record.body);
    setPreview(false);
    setSaveError("");
  }

  async function handleSave() {
    // 型のまま、または空のときは保存できない（追加と同じ判定）。
    // 送っている間の2回目は無視する。state（saving）は同じ tick の2回目ではまだ false のままなので、ref で止める
    if (draft === null || savingRef.current || isRecordBodyBlank(draft, kind))
      return;
    setSaveError("");
    savingRef.current = true;
    setSaving(true);
    const result = await updateRecord(record.id, draft);
    savingRef.current = false;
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
    <li className="mb-10 border-t border-frame pt-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <RecordDateTime
          createdAt={record.createdAt}
          editedAt={record.editedAt}
          today={today}
        />
        {/* 編集中は「添付」「編集」「削除」を出さない */}
        {draft === null && (
          <div className="flex shrink-0 gap-3 whitespace-nowrap">
            <AttachmentUploadButton
              recordId={record.id}
              onAdded={onAttachmentsAdded}
              onRecordGone={onDeleted}
              onError={setAttachError}
            />
            <button
              type="button"
              onClick={startEdit}
              className="text-sm text-accent"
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
        // スマホでは、幅の広い表などがあっても画面全体を動かさず、本文の中だけを横に動かす。
        // 2列のとき（lg 以上）も、はみ出した表が右の列に重ならないように、同じにする
        <div className="overflow-x-auto md:overflow-visible lg:overflow-x-auto">
          <Markdown>{hideEmptyTemplateSections(record.body, kind)}</Markdown>
        </div>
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
              className="bg-foreground px-4 py-1 text-background disabled:opacity-50"
            >
              {saving ? "保存中…" : "保存"}
            </button>
            {/* キャンセルは確認なしで表示に戻す。送っている間は押せない */}
            <button
              type="button"
              onClick={() => setDraft(null)}
              disabled={saving}
              className="border px-4 py-1 disabled:opacity-50"
            >
              キャンセル
            </button>
          </div>
          {saveError && <p className="mt-2 text-danger">{saveError}</p>}
        </div>
      )}

      {/* 添付は、表示中も編集中も出す（添付の「削除」は表示中だけ） */}
      <RecordAttachments
        attachments={record.attachments}
        editing={draft !== null}
        onDeleted={onAttachmentDeleted}
        onError={setAttachError}
      />

      {/* 添付の追加と削除のエラー文（新しいほうだけ出す）。
          追加の API のエラー文は、ファイルごとに1行なので、改行をそのまま出す */}
      {attachError && (
        <p className="mt-2 whitespace-pre-line text-danger">{attachError}</p>
      )}
      {deleteError && <p className="mt-2 text-danger">{deleteError}</p>}
    </li>
  );
}
