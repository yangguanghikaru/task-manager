"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { formatDateJa, getTodayInTokyo } from "@/lib/date";
import type { TaskKindValue } from "@/lib/labels";
import {
  countUnfinishedByProject,
  filterByProject,
  resolveProjectFilter,
  resolveSelectedTask,
  sortTaskList,
} from "@/lib/task-list";
import type { TodayTaskStatus } from "@/lib/today-tasks";
import TaskDetailPanel from "./TaskDetailPanel";
import TaskForm from "./TaskForm";

export type TaskRow = {
  id: number;
  title: string;
  dueDate: string | null;
  followUpDate: string | null;
  status: TodayTaskStatus;
  kind: TaskKindValue;
  projectId: number;
  project: { id: number; name: string };
  assignee: { id: number; name: string; isMe: boolean };
  requester: { id: number; name: string } | null;
};

type ProjectRow = { id: number; name: string };

type LoadResult =
  | { ok: true; tasks: TaskRow[]; projects: ProjectRow[]; today: string }
  | { ok: false; error: string };

// API からデータを取得する（S1 の loadTodayData と同じ形）。
// 注意：res.json() の結果に型をつけるのは、この関数の中だけにする。
// ここは型のチェックが効かない境目なので、API の返す項目を変えたら、ここの型も合わせて直す
async function loadTasks(): Promise<LoadResult> {
  const [tasksRes, projectsRes] = await Promise.all([
    fetch("/api/tasks"),
    fetch("/api/projects?status=IN_PROGRESS"),
  ]);
  if (!tasksRes.ok || !projectsRes.ok) {
    return { ok: false, error: "データの取得に失敗しました" };
  }
  const tasks: TaskRow[] = await tasksRes.json();
  const projects: ProjectRow[] = await projectsRes.json();
  // 「今日」は、データを取得するたびに、ブラウザで現在時刻から求める（S1 と同じ）
  return { ok: true, tasks, projects, today: getTodayInTokyo(new Date()) };
}

export default function TasksView() {
  const router = useRouter();
  const searchParams = useSearchParams();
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

  const { tasks, projects, today } = result;

  // 絞り込みと選択は useState に写さず、描画のたびに URL から求める
  // （画面を移動しても state は残るため、写すと URL とずれるおそれがある。ADR-017）
  const { projectId, notFound } = resolveProjectFilter(
    searchParams.get("project"),
    projects,
  );
  const counts = countUnfinishedByProject(
    tasks,
    projects.map((p) => p.id),
  );
  const rows = sortTaskList(filterByProject(tasks, projectId));
  const selectedTask = resolveSelectedTask(searchParams.get("selected"), rows);

  // ?project= を残したまま、?selected= だけを変える。
  // replace は「戻る」の履歴を増やさない。scroll: false は、ページの先頭へのスクロールを止める
  function selectTask(id: number) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("selected", String(id));
    router.replace(`/tasks?${params}`, { scroll: false });
  }

  return (
    <main className="p-8">
      <h1 className="mb-4 text-2xl font-bold">タスク一覧</h1>

      <div className="grid grid-cols-[12rem_1fr_16rem] gap-8">
        <nav aria-label="プロジェクト">
          <ul>
            <ProjectLink
              href="/tasks"
              label={`すべて（${counts.total}）`}
              selected={projectId === null}
            />
            {projects.map((p) => (
              <ProjectLink
                key={p.id}
                href={`/tasks?project=${p.id}`}
                label={`${p.name}（${counts.byProject.get(p.id) ?? 0}）`}
                selected={projectId === p.id}
              />
            ))}
          </ul>
        </nav>

        <section>
          {notFound && (
            <p className="mb-2 text-red-500">
              指定されたプロジェクトは見つかりません。すべてのタスクを表示しています。
            </p>
          )}
          {rows.length === 0 ? (
            <p>タスクはありません</p>
          ) : (
            <TaskTable
              tasks={rows}
              today={today}
              showProject={projectId === null}
              selectedId={selectedTask?.id ?? null}
              onSelect={selectTask}
            />
          )}
        </section>

        <div>
          <TaskDetailPanel task={selectedTask} today={today} />
          <TaskForm onCreated={() => setReloadKey((k) => k + 1)} />
        </div>
      </div>
    </main>
  );
}

// 左：プロジェクト一覧の1行
function ProjectLink({
  href,
  label,
  selected,
}: {
  href: string;
  label: string;
  selected: boolean;
}) {
  return (
    <li className="py-1">
      <Link
        href={href}
        className={selected ? "font-bold" : "hover:underline"}
        aria-current={selected ? "page" : undefined}
      >
        {label}
      </Link>
    </li>
  );
}

// 中央：タスク一覧
function TaskTable({
  tasks,
  today,
  showProject,
  selectedId,
  onSelect,
}: {
  tasks: TaskRow[];
  today: string;
  showProject: boolean;
  selectedId: number | null;
  onSelect: (id: number) => void;
}) {
  return (
    <table className="w-full text-left">
      <thead>
        <tr className="border-b">
          <th className="py-2">タイトル</th>
          {showProject && <th className="py-2">プロジェクト</th>}
          <th className="py-2">担当者</th>
          <th className="py-2">期日</th>
        </tr>
      </thead>
      <tbody>
        {tasks.map((task) => (
          <tr
            key={task.id}
            className={`cursor-pointer border-b ${task.id === selectedId ? "bg-blue-500/20" : ""}`}
            onClick={() => onSelect(task.id)}
          >
            <td className="py-2">
              {/* キーボードで選ぶためのボタン。押したときのクリックは <tr> の onClick に伝わる */}
              <button type="button" className="cursor-pointer text-left">
                {task.title}
              </button>
            </td>
            {showProject && <td className="py-2">{task.project.name}</td>}
            <td className="py-2">
              {task.assignee.name}
              {!task.assignee.isMe && (
                <span className="ml-2 text-sm text-orange-600">依頼中</span>
              )}
            </td>
            <td className="py-2">
              {task.dueDate === null ? "—" : formatDateJa(task.dueDate, today)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
