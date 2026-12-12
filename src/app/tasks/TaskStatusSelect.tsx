"use client";

import { useState } from "react";
import { TASK_STATUS_LABELS } from "@/lib/labels";
import { sendRequest } from "@/lib/request";
import type { TodayTaskStatus } from "@/lib/today-tasks";
import type { TaskRow } from "./TasksView";

const UPDATE_ERROR = "更新に失敗しました";

// 詳細パネルのステータスの欄。選んだらすぐに保存する。
// 失敗したら、API のエラー文（なければ「更新に失敗しました」）を出す
export default function TaskStatusSelect({
  task,
  onUpdated,
}: {
  task: TaskRow;
  onUpdated: (task: TaskRow) => void;
}) {
  // 保存を送っている間だけ、選んだ値を持つ。それ以外は null で、欄の値は task.status から決める
  const [saving, setSaving] = useState<TodayTaskStatus | null>(null);
  // 失敗したときのエラー文。失敗していなければ null
  const [error, setError] = useState<string | null>(null);

  async function handleChange(status: TodayTaskStatus) {
    if (status === task.status) return;
    setSaving(status);
    setError(null);
    // 注意：PATCH の返事の型（TaskRow）は、sendRequest に渡すところだけでつける
    // （API の返す項目を変えたら、sendRequest に渡す型も合わせて直す）
    // sendRequest は例外を投げない（失敗も結果で返す）ので、try/finally なしで必ず次の行に来る
    const result = await sendRequest<TaskRow>(`/api/tasks/${task.id}`, {
      method: "PATCH",
      body: { status },
      defaultError: UPDATE_ERROR,
    });
    setSaving(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    // 成功でも返事がない（204）と、表示を置き換えられないので失敗にする（今の API は 200 でタスクを返すので、起きない）
    if (result.data === null) {
      setError(UPDATE_ERROR);
      return;
    }
    onUpdated(result.data);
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
      {error !== null && <p className="mt-1 text-red-500">{error}</p>}
    </>
  );
}
