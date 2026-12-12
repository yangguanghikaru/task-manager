"use client";

import { useEffect, useState } from "react";
import Markdown from "@/components/Markdown";
import { formatDateTimeJa } from "@/lib/date";
import type { TaskKindValue } from "@/lib/labels";
import { hideEmptyTemplateSections } from "@/lib/record-template";
import type { RecordRow } from "./record-types";

type LoadState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "loaded"; record: RecordRow | null }; // null = 記録なし

// 記録の一覧（新しい順）を取得して、先頭（最新）の1件を返す。取れなかったら null ではなく error にする。
// 注意：res.json() の結果に型をつけるのは、この関数の中だけにする（API の返す項目を変えたら、ここも合わせて直す）
async function loadLatestRecord(taskId: number): Promise<LoadState> {
  try {
    const res = await fetch(`/api/tasks/${taskId}/records`);
    if (!res.ok) return { status: "error" };
    const records: RecordRow[] = await res.json();
    return { status: "loaded", record: records[0] ?? null };
  } catch {
    // サーバーにつながらないときなど。返事が JSON でないときも、ここに来る
    return { status: "error" };
  }
}

/**
 * S2 の詳細パネルに出す、最新の対応記録の抜粋（S2 だけで使う）。
 * - 取り直すのは、タスクを選び直したとき（taskId が変わったとき）だけ。ステータスを変えても取り直さない
 * - 親は key={taskId} で置くので、別のタスクを選ぶと作り直され、前のタスクの結果は出ない。
 *   さらに、古い返事は捨てる（S3 の読み込みと同じ）
 */
export default function LatestRecord({
  taskId,
  kind,
  today,
}: {
  taskId: number;
  kind: TaskKindValue;
  today: string;
}) {
  const [state, setState] = useState<LoadState>({ status: "loading" });

  useEffect(() => {
    let ignore = false;
    loadLatestRecord(taskId).then((loaded) => {
      if (!ignore) setState(loaded);
    });
    return () => {
      ignore = true;
    };
  }, [taskId]);

  if (state.status === "loading") {
    return <p className="text-sm">読み込み中…</p>;
  }
  if (state.status === "error") {
    return <p className="text-sm text-gray-500">記録を読み込めませんでした</p>;
  }
  const { record } = state;
  if (record === null) {
    return <p className="text-sm">記録なし</p>;
  }

  return (
    <div>
      {/* 日時の出し方は S3 の記録の一覧と同じ */}
      <p className="text-sm text-gray-500">
        {formatDateTimeJa(record.createdAt, today)}
        {record.editedAt !== null && (
          <span className="ml-2">
            （編集 {formatDateTimeJa(record.editedAt, today)}）
          </span>
        )}
      </p>
      {/* 4行ぶん（prose-sm の1行 = 1.5rem × 4 = 6rem）で切り、はみ出た分は見せない。
          prose-sm の行の高さは、文字 14px × 24/14 = 24px
          （出典：node_modules/@tailwindcss/typography/src/styles.js の sm）。
          line-clamp は見出し・リスト・表など複数のブロックをまたぐと切り方が安定しないので、高さで切る */}
      <div className="max-h-24 overflow-hidden">
        <Markdown size="sm">
          {hideEmptyTemplateSections(record.body, kind)}
        </Markdown>
      </div>
    </div>
  );
}
