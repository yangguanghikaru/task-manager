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
import TaskForm, { type CreatedTask } from "./TaskForm";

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

  useEffect(() => {
    loadTasks().then(setResult);
  }, []);

  if (result === null) {
    return <p className="p-8">読み込み中…</p>;
  }
  if (!result.ok) {
    return <p className="p-8 text-red-500">{result.error}</p>;
  }

  const { tasks, projects, today } = result;

  // 絞り込みと、右のパネルに何を出すかは useState に写さず、描画のたびに URL から求める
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
  // ?new=1 のときは登録フォームを出すので、?selected= があっても選択中にしない
  const isNew = searchParams.get("new") === "1";
  const selectedTask = isNew
    ? null
    : resolveSelectedTask(searchParams.get("selected"), rows);

  // URL のクエリのうち、渡した項目だけを変える（null は項目を外す）。
  // replace は「戻る」の履歴を増やさない。scroll: false は、ページの先頭へのスクロールを止める
  function replaceQuery(changes: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) params.delete(key);
      else params.set(key, value);
    }
    const query = params.toString();
    router.replace(query === "" ? "/tasks" : `/tasks?${query}`, {
      scroll: false,
    });
  }

  // 一覧を取得し直してから URL を変える。先に URL を変えると、新しいタスクがまだ一覧にないため、
  // 一瞬「タスクを選んでください」が出る
  async function handleCreated(task: CreatedTask) {
    setResult(await loadTasks());

    // 待っている間に、別の画面や行へ移っていたら、URL を変えない（移動先から引き戻さないため）
    const { pathname, search } = window.location;
    if (pathname !== "/tasks" || new URLSearchParams(search).get("new") !== "1")
      return;

    replaceQuery({
      selected: String(task.id),
      new: null,
      // 絞り込み中なら、登録したタスクのプロジェクトに合わせる（同じなら変わらない）
      ...(projectId !== null && { project: String(task.projectId) }),
    });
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
          <button
            type="button"
            className="mb-2 rounded bg-blue-600 px-4 py-1 text-white"
            onClick={() => replaceQuery({ selected: null, new: "1" })}
          >
            新規登録
          </button>
          {rows.length === 0 ? (
            <p>タスクはありません</p>
          ) : (
            <TaskTable
              tasks={rows}
              today={today}
              showProject={projectId === null}
              selectedId={selectedTask?.id ?? null}
              onSelect={(id) =>
                replaceQuery({ selected: String(id), new: null })
              }
            />
          )}
        </section>

        {isNew ? (
          // key：「戻る」などで、フォームを開いたままプロジェクトが変わったら、初期値から作り直す
          <TaskForm
            key={projectId ?? "all"}
            initialProjectId={projectId}
            onCreated={handleCreated}
            onCancel={() => replaceQuery({ new: null })}
          />
        ) : (
          <TaskDetailPanel task={selectedTask} today={today} />
        )}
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
