import { formatFileSize } from "@/lib/file-size";
import type { AttachmentRow } from "../record-types";
import AttachmentDeleteButton from "./AttachmentDeleteButton";

/**
 * 対応記録の添付の一覧（S3 だけで使う）。並びは API が返す順（古い順）のまま。0件なら何も出さない。
 * - 画像：小さく出す。押すと新しいタブで開く。下にファイル名と大きさ
 * - PDF：「ファイル名（大きさ）」のリンク。新しいタブで開く
 * - 名前と大きさの横に「削除」を出す。記録の編集中は出さない（「添付」「編集」「削除」と同じ）
 */
export default function RecordAttachments({
  attachments,
  editing,
  onDeleted,
  onError,
}: {
  attachments: AttachmentRow[];
  editing: boolean;
  onDeleted: (attachmentId: number) => void;
  onError: (message: string) => void;
}) {
  if (attachments.length === 0) return null;

  return (
    <ul className="mt-3 space-y-2">
      {attachments.map((a) => {
        const url = `/api/attachments/${a.id}`;
        const label = `${a.fileName}（${formatFileSize(a.size)}）`;
        const deleteButton = !editing && (
          <AttachmentDeleteButton
            attachmentId={a.id}
            onDeleted={() => onDeleted(a.id)}
            onError={onError}
          />
        );
        if (a.mimeType.startsWith("image/")) {
          return (
            <li key={a.id}>
              <a href={url} target="_blank" rel="noopener noreferrer">
                {/* 自分の API が返す画像なので、next/image の最適化（大きさの変換など）は使わない */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={url}
                  alt={a.fileName}
                  className="max-h-40 rounded border"
                />
              </a>
              <div className="mt-1 flex items-baseline gap-3">
                <p className="text-xs break-all text-gray-500">{label}</p>
                {deleteButton}
              </div>
            </li>
          );
        }
        return (
          <li key={a.id} className="flex items-baseline gap-3">
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm break-all text-blue-600 underline"
            >
              {label}
            </a>
            {deleteButton}
          </li>
        );
      })}
    </ul>
  );
}
