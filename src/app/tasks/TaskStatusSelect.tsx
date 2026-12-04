"use client";

import { useState } from "react";
import { TASK_STATUS_LABELS } from "@/lib/labels";
import type { TodayTaskStatus } from "@/lib/today-tasks";
import type { TaskRow } from "./TasksView";

// 詳細パネルのステータスの欄。選んだらすぐに保存する
export default function TaskStatusSelect({
  task,
  onUpdated,
}: {
  task: TaskRow;
  onUpdated: (task: TaskRow) => void;
}) {
  // 保存を送っている間だけ、選んだ値を持つ。それ以外は null で、欄の値は task.status から決める
  const [saving, setSaving] = useState<TodayTaskStatus | null>(null);
  const [failed, setFailed] = useState(false);

  async function handleChange(status: TodayTaskStatus) {
    if (status === task.status) return;
    setSaving(status);
    setFailed(false);
    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        setFailed(true);
        return;
      }
      // 注意：res.json() の結果に型をつけるのは、ここだけにする。
      // ここは型のチェックが効かない境目なので、API の返す項目を変えたら、TaskRow も合わせて直す
      const updated: TaskRow = await res.json();
      onUpdated(updated);
    } catch {
      // サーバーにつながらないときなど（fetch が例外を投げる）
      setFailed(true);
    } finally {
      setSaving(null);
    }
  }

  return (
    <>
      <select
        aria-label="ステータス"
        className="rounded border bg-white px-2 py-1 text-black disabled:opacity-50"
        value={saving ?? task.status}
        disabled={saving !== null}
        onChange={(e) => handleChange(e.target.value as TodayTaskStatus)}
      >
        {Object.entries(TASK_STATUS_LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      {saving !== null && <span className="ml-2">保存中…</span>}
      {failed && <p className="mt-1 text-red-500">更新に失敗しました</p>}
    </>
  );
}
