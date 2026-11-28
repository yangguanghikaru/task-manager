"use client";

import { useEffect, useState } from "react";
import TaskForm from "./TaskForm";

type TaskRow = {
  id: number;
  title: string;
  dueDate: string | null;
  project: { id: number; name: string };
  assignee: { id: number; name: string; isMe: boolean };
};

export default function TasksPage() {
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    async function load() {
      const res = await fetch("/api/tasks");
      const data: TaskRow[] = await res.json();
      setTasks(data);
      setLoading(false);
    }
    load();
  }, [reloadKey]);

  if (loading) {
    return <p className="p-8">読み込み中…</p>;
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
          {tasks.map((task) => (
            <tr key={task.id} className="border-b">
              <td className="py-2">{task.title}</td>
              <td className="py-2">{task.project.name}</td>
              <td className="py-2">
                {task.assignee.name}
                {!task.assignee.isMe && (
                  <span className="ml-2 text-sm text-orange-600">依頼中</span>
                )}
              </td>
              <td className="py-2">{task.dueDate ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
