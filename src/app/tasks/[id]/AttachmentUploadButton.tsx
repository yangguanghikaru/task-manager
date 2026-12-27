"use client";

import { useRef, useState } from "react";
import { uploadAttachments } from "@/lib/attachment-upload";
import { sendRequest, type RequestResult } from "@/lib/request";
import type { AttachmentRow } from "../record-types";

const DEFAULT_ERROR = "添付に失敗しました";

// 選ぶときの絞り込みだけ。種類の判定は API が中身で行う（ADR-022）
const ACCEPT = "application/pdf,image/png,image/jpeg,image/gif,image/webp";

// 1ファイルを送る
async function sendAttachment(
  recordId: number,
  file: File,
): Promise<RequestResult<AttachmentRow[]>> {
  const formData = new FormData();
  formData.append("files", file);
  const result = await sendRequest<AttachmentRow[]>(
    `/api/records/${recordId}/attachments`,
    { method: "POST", body: formData, defaultError: DEFAULT_ERROR },
  );
  // 成功でも返事がないと、一覧に足せないので失敗にする（今の API は 201 で配列を返すので、起きない）
  if (result.ok && result.data === null) {
    return { ok: false, status: result.status, error: DEFAULT_ERROR };
  }
  return result;
}

/**
 * 対応記録の「添付」ボタン（S3 だけで使う）。ファイルを選んだら、すぐに POST /api/records/[id]/attachments を、
 * 1ファイルずつ、選んだ順に送る（順番と失敗のまとめ方は src/lib/attachment-upload.ts）。
 * - 成功：1つ送れるたびに、返った添付の配列を onAdded に渡す
 * - 404：記録がもうないので、残りを送らずに onRecordGone を呼ぶ（記録の編集の 404 と同じ扱い）
 * - それ以外の失敗：残りも送ってから、失敗したファイルごとに1行の文を onError に渡す。エラー文は、記録の下に親が出す
 * 注意：返事の型（AttachmentRow[]）は、sendRequest に渡すところだけでつける
 * （API は recordId も返すが、画面では使わないので型に入れない）
 */
export default function AttachmentUploadButton({
  recordId,
  onAdded,
  onRecordGone,
  onError,
}: {
  recordId: number;
  onAdded: (attachments: AttachmentRow[]) => void;
  onRecordGone: () => void;
  onError: (message: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false); // 送っている間だけ true（表示に使う）
  const [progress, setProgress] = useState({ current: 0, total: 0 }); // 何番目を送っているか（表示に使う）
  // 同じく送っている間だけ true（2回目を止める判定に使う。S2 の TaskForm と同じ）。
  // state（uploading）は、同じ tick の2回目の呼び出しではまだ false のまま（再描画の前なので）で間に合わないので、ref で止める
  const uploadingRef = useRef(false);

  async function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const files = Array.from(input.files ?? []);
    if (files.length === 0 || uploadingRef.current) return;

    uploadingRef.current = true;
    onError("");
    setUploading(true);
    setProgress({ current: 0, total: 0 });
    const { recordGone, errors } = await uploadAttachments(files, {
      send: (file) => sendAttachment(recordId, file),
      onAdded,
      onProgress: (current, total) => setProgress({ current, total }),
    });
    uploadingRef.current = false;
    setUploading(false);
    // 同じファイルをもう一度選んでも change が起きるように、選んだ値を空に戻す
    input.value = "";

    if (recordGone) onRecordGone();
    else if (errors.length > 0) onError(errors.join("\n"));
  }

  // 1ファイルだけのときは、何番目かを出さない
  const uploadingLabel =
    progress.total > 1
      ? `添付中…（${progress.current}/${progress.total}）`
      : "添付中…";

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPT}
        onChange={handleChange}
        className="hidden"
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        className="text-sm text-blue-600 disabled:opacity-50"
      >
        {uploading ? uploadingLabel : "添付"}
      </button>
    </>
  );
}
