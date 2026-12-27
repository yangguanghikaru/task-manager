"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import Markdown from "@/components/Markdown";
import { formatDateJa, getTodayInTokyo } from "@/lib/date";
import {
  PROJECT_CATEGORY_LABELS,
  PROJECT_PHASE_LABELS,
  PROJECT_STATUS_LABELS,
  projectMemoLabel,
  TASK_STATUS_LABELS,
} from "@/lib/labels";
import type {
  ProjectCategoryValue,
  ProjectPhaseValue,
  ProjectStatusValue,
} from "@/lib/master-validation";
import { sortTaskList } from "@/lib/task-list";
import type { TodayTaskStatus } from "@/lib/today-tasks";
import ProjectMemoEditor from "./ProjectMemoEditor";

// GET /api/projects/[id] が返す項目のうち、この画面で使うもの
export type ProjectDetail = {
  id: number;
  name: string;
  phase: ProjectPhaseValue;
  plName: string | null;
  status: ProjectStatusValue;
  memo: string;
  nextMeetingDate: string | null;
  category: ProjectCategoryValue;
};

// GET /api/tasks が返す項目のうち、この画面で使うもの
type ProjectTaskRow = {
  id: number;
  title: string;
  status: TodayTaskStatus;
  dueDate: string | null;
  projectId: number;
};

type LoadResult =
  | { ok: true; project: ProjectDetail; tasks: ProjectTaskRow[]; today: string }
  | { ok: false; error: string };

// API からデータを取得する（S3 の loadTaskDetail と同じ形）。
// タスクは未完了だけを取り、このプロジェクトのものに画面の側で絞る（ADR-018）。
// 注意：res.json() の結果に型をつけるのは、この関数の中だけにする。
// ここは型のチェックが効かない境目なので、API の返す項目を変えたら、ここの型も合わせて直す
async function loadProject(id: string): Promise<LoadResult> {
  try {
    const [projectRes, tasksRes] = await Promise.all([
      fetch(`/api/projects/${encodeURIComponent(id)}`),
      fetch("/api/tasks"),
    ]);
    // id が不正（400）か、プロジェクトが存在しない（404）
    if (projectRes.status === 400 || projectRes.status === 404) {
      return { ok: false, error: "プロジェクトが見つかりません" };
    }
    if (!projectRes.ok || !tasksRes.ok) {
      return { ok: false, error: "データの取得に失敗しました" };
    }
    const project: ProjectDetail = await projectRes.json();
    const allTasks: ProjectTaskRow[] = await tasksRes.json();
    const tasks = sortTaskList(
      allTasks.filter((t) => t.projectId === project.id),
    );
    // 「今日」は、データを取得するたびに、ブラウザで現在時刻から求める（S1 と同じ）
    return { ok: true, project, tasks, today: getTodayInTokyo(new Date()) };
  } catch {
    // サーバーにつながらないときなど。返事が JSON でないときも、ここに来る（LatestRecord と同じ）
    return { ok: false, error: "データの取得に失敗しました" };
  }
}

/**
 * S7 プロジェクト（/projects/[id]）。プロジェクトの項目、次回ミーティング日、顧客メモ、未完了のタスクを出す。
 * 顧客メモと次回ミーティング日は、「メモを編集」で編集する（名前・フェーズ・PL は、ここでは編集しない）
 */
export default function ProjectView() {
  const { id } = useParams<{ id: string }>();
  // どの id の結果かも持つ。別のプロジェクトへ移ったとき、前のプロジェクトの内容を出さないため（S3 と同じ）
  const [loaded, setLoaded] = useState<{
    id: string;
    result: LoadResult;
  } | null>(null);
  // メモを編集しているプロジェクトの id（null なら表示中）。id で持つ理由は S3 の editingId と同じ
  const [editingId, setEditingId] = useState<number | null>(null);

  useEffect(() => {
    // すばやく移動したとき、古い返事が新しい結果を上書きしないように捨てる
    let ignore = false;
    loadProject(id).then((result) => {
      if (!ignore) setLoaded({ id, result });
    });
    return () => {
      ignore = true;
    };
  }, [id]);

  if (loaded === null || loaded.id !== id) {
    return <p className="p-4 md:p-8">読み込み中…</p>;
  }
  const { result } = loaded;
  if (!result.ok) {
    return <p className="p-4 md:p-8 text-red-500">{result.error}</p>;
  }

  const { project, tasks, today } = result;
  const editing = editingId === project.id;

  // 保存できたら、API が返したプロジェクトで置き換える（取り直さない）。
  // 送っている間に別のプロジェクトへ移っていたら、何もしない
  function handleSaved(saved: ProjectDetail) {
    setLoaded((prev) =>
      prev?.result.ok && prev.result.project.id === saved.id
        ? { ...prev, result: { ...prev.result, project: saved } }
        : prev,
    );
    setEditingId(null);
  }

  return (
    <main className="max-w-3xl p-4 md:p-8">
      <h1 className="mb-2 text-2xl font-bold">{project.name}</h1>
      {/* 個人のプロジェクトは、フェーズと PL 名を使わない（ADR-027） */}
      <p className="mb-6 text-gray-500">
        {project.category === "PERSONAL"
          ? `${PROJECT_CATEGORY_LABELS.PERSONAL}・`
          : `${PROJECT_PHASE_LABELS[project.phase]}・PL ${project.plName ?? "—"}・`}
        {PROJECT_STATUS_LABELS[project.status]}
      </p>

      {editing ? (
        <ProjectMemoEditor
          project={project}
          onSaved={handleSaved}
          onCancel={() => setEditingId(null)}
        />
      ) : (
        <section className="mb-8">
          <h2 className="mb-2 text-lg font-bold">次回ミーティング</h2>
          <p className="mb-4">
            {project.nextMeetingDate === null
              ? "—"
              : formatDateJa(project.nextMeetingDate, today)}
          </p>
          <h2 className="mb-2 text-lg font-bold">
            {projectMemoLabel(project.category)}
          </h2>
          <div className="mb-4">
            {project.memo === "" ? (
              <p>—</p>
            ) : (
              <Markdown size="sm">{project.memo}</Markdown>
            )}
          </div>
          <button
            type="button"
            onClick={() => setEditingId(project.id)}
            className="rounded border px-4 py-1"
          >
            メモを編集
          </button>
        </section>
      )}

      <section>
        <h2 className="mb-2 text-lg font-bold">未完了のタスク</h2>
        {tasks.length === 0 ? (
          <p className="mb-4 text-gray-500">未完了のタスクはありません</p>
        ) : (
          <ul className="mb-4">
            {/* 期日の古い順（期日なしは末尾。S2 の一覧と同じ並び） */}
            {tasks.map((task) => (
              <li key={task.id} className="flex gap-2 border-t py-1">
                <Link
                  href={`/tasks/${task.id}`}
                  className="min-w-0 break-all text-blue-600 underline"
                >
                  {task.title}
                </Link>
                <span className="shrink-0 text-gray-500">
                  {TASK_STATUS_LABELS[task.status]}・
                  {task.dueDate === null
                    ? "期日なし"
                    : formatDateJa(task.dueDate, today)}
                </span>
              </li>
            ))}
          </ul>
        )}
        {/* 終了したプロジェクトには、タスクを登録できない（API が 400 を返す）ので出さない */}
        {project.status === "IN_PROGRESS" && (
          <Link
            href={`/tasks?project=${project.id}&new=1`}
            className="text-blue-600 underline"
          >
            タスクを追加
          </Link>
        )}
      </section>
    </main>
  );
}
