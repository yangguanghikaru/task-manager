"use client";

import { useEffect, useState } from "react";
import { TASK_STATUS_LABELS } from "@/lib/labels";
import type { RelatedTask } from "@/lib/related-tasks";
import TaskLink from "./TaskLink";

type LoadResult =
  { ok: true; tasks: RelatedTask[] } | { ok: false; error: string };

// API からデータを取得する（ReportView の loadReport と同じ形）。
// 注意：res.json() の結果に型をつけるのは、この関数の中だけにする。
// ここは型のチェックが効かない境目なので、API の返す項目を変えたら、ここの型も合わせて直す
async function loadRelated(taskId: number): Promise<LoadResult> {
  try {
    const res = await fetch(`/api/tasks/${taskId}/related`);
    if (!res.ok) {
      return { ok: false, error: "データの取得に失敗しました" };
    }
    const tasks: RelatedTask[] = await res.json();
    return { ok: true, tasks };
  } catch {
    // サーバーにつながらないときなど。返事が JSON でないときも、ここに来る（LatestRecord と同じ）
    return { ok: false, error: "データの取得に失敗しました" };
  }
}

// S3 の「同じ技術タグのタスク」（要件定義書 9章の「ナレッジ機能（保留）」の最小版）。
// 開いたときに1回だけ取得する。タグを付け外ししたときは、親が key を変えて作り直す（取り直す）
export default function RelatedTasks({ taskId }: { taskId: number }) {
  const [result, setResult] = useState<LoadResult | null>(null);

  useEffect(() => {
    // 前の取得の返事があとから届いても、表示に使わない
    let ignore = false;
    loadRelated(taskId).then((loaded) => {
      if (!ignore) setResult(loaded);
    });
    return () => {
      ignore = true;
    };
  }, [taskId]);

  return (
    <section className="mb-8 max-w-2xl">
      <h2 className="mb-3 text-lg font-bold">同じ技術タグのタスク</h2>
      {result === null ? (
        <p>読み込み中…</p>
      ) : !result.ok ? (
        <p className="text-red-500">{result.error}</p>
      ) : result.tasks.length === 0 ? (
        <p className="text-gray-500">同じタグのタスクはありません</p>
      ) : (
        <ul>
          {/* API が返す順（同じタグの数が多い順 → 新しい順）のまま並べる */}
          {result.tasks.map((task) => (
            <li
              key={task.id}
              className="flex flex-col border-t py-1 md:flex-row md:gap-2"
            >
              <TaskLink task={task} />
              <span className="shrink-0 text-gray-500">
                {task.projectName}・{TASK_STATUS_LABELS[task.status]}・
                {task.sharedTags.map((t) => t.name).join("、")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
