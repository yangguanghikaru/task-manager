import { formatDateTimeJa } from "@/lib/date";

/**
 * 対応記録の作成日時と、編集したときは「（編集 …）」を出す。
 * S2 の詳細パネルの最新の記録（LatestRecord）と、S3 の記録の一覧（RecordItem）で共通
 */
export default function RecordDateTime({
  createdAt,
  editedAt,
  today,
}: {
  createdAt: string;
  editedAt: string | null;
  today: string;
}) {
  return (
    <p className="text-sm text-gray-500">
      {formatDateTimeJa(createdAt, today)}
      {editedAt !== null && (
        <span className="ml-2">
          （編集 {formatDateTimeJa(editedAt, today)}）
        </span>
      )}
    </p>
  );
}
