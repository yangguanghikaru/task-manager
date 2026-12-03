"use client";

import { useEffect, useState } from "react";
import { formatDateJa, getTodayInTokyo } from "@/lib/date";
import TaskForm from "./TaskForm";

type TaskRow = {
  id: number;
  title: string;
  dueDate: string | null;
  project: { id: number; name: string };
  assignee: { id: number; name: string; isMe: boolean };
};

type LoadResult =
  { ok: true; tasks: TaskRow[]; today: string } | { ok: false; error: string };

// API からデータを取得する（S1 の loadTodayData と同じ形）。
// 注意：res.json() の結果に型をつけるのは、この関数の中だけにする。
// ここは型のチェックが効かない境目なので、API の返す項目を変えたら、ここの型も合わせて直す
async function loadTasks(): Promise<LoadResult> {
  const res = await fetch("/api/tasks");
  if (!res.ok) {
    return { ok: false, error: "データの取得に失敗しました" };
  }
  const tasks: TaskRow[] = await res.json();
  // 「今日」は、データを取得するたびに、ブラウザで現在時刻から求める（S1 と同じ）
  return { ok: true, tasks, today: getTodayInTokyo(new Date()) };
}

export default function TasksPage() {
  const [result, setResult] = useState<LoadResult | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    loadTasks().then(setResult);
  }, [reloadKey]);

  if (result === null) {
    return <p className="p-8">読み込み中…</p>;
  }
  if (!result.ok) {
    return <p className="p-8 text-red-500">{result.error}</p>;
  }

  return (
    <main className="p-8">
      <h1 className="mb-4 text-2xl font-bold">タスク一覧</h1>

      <TaskForm onCreated={() => setReloadKey((k) => k + 1)} />

      <table className="w-full text-left">
        <thead>
          <tr className="border-b">
            <th className="py-2">タイトル</th>
            <th className="py-2">プロジェクト</th>
            <th className="py-2">担当者</th>
            <th className="py-2">期日</th>
          </tr>
        </thead>
        <tbody>
          {result.tasks.map((task) => (
            <tr key={task.id} className="border-b">
              <td className="py-2">{task.title}</td>
              <td className="py-2">{task.project.name}</td>
              <td className="py-2">
                {task.assignee.name}
                {!task.assignee.isMe && (
                  <span className="ml-2 text-sm text-orange-600">依頼中</span>
                )}
              </td>
              <td className="py-2">
                {task.dueDate === null
                  ? "—"
                  : formatDateJa(task.dueDate, result.today)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
