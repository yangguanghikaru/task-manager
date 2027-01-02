"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { formatDateJa, getTodayInTokyo } from "@/lib/date";
import type { TaskKindValue } from "@/lib/labels";
import {
  countUnfinishedByProject,
  filterByProject,
  filterTasks,
  needsFinished,
  resolveProjectFilter,
  resolveSelectedTask,
  resolveTaskFilters,
  sortTaskList,
  type TaskFilters,
} from "@/lib/task-list";
import type { TodayTaskStatus } from "@/lib/today-tasks";
import TaskDetailPanel from "./TaskDetailPanel";
import ReloadError, { RELOAD_ERROR } from "@/components/ReloadError";
import type { TagOption } from "@/components/TagFilterSelect";
import TaskFilterBar, { FILTER_KEYS, type PersonRow } from "./TaskFilterBar";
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
  tags: { id: number; name: string }[]; // 技術タグ（id の順）
};

type ProjectRow = { id: number; name: string };

type LoadResult =
  | {
      ok: true;
      tasks: TaskRow[];
      projects: ProjectRow[];
      people: PersonRow[];
      tags: TagOption[]; // GET /api/tags（技術タグの絞り込みの選択肢。登録順）
      today: string;
      includeFinished: boolean; // tasks に完了したタスクも入っているか
    }
  | { ok: false; error: string };

// API からデータを取得する（S1 の loadTodayData と同じ形）。
// 注意：res.json() の結果に型をつけるのは、この関数の中だけにする。
// ここは型のチェックが効かない境目なので、API の返す項目を変えたら、ここの型も合わせて直す
async function loadTasks(includeFinished: boolean): Promise<LoadResult> {
  try {
    const [tasksRes, projectsRes, peopleRes, tagsRes] = await Promise.all([
      fetch(includeFinished ? "/api/tasks?includeFinished=true" : "/api/tasks"),
      fetch("/api/projects?status=IN_PROGRESS"),
      fetch("/api/people"),
      fetch("/api/tags"),
    ]);
    if (!tasksRes.ok || !projectsRes.ok || !peopleRes.ok || !tagsRes.ok) {
      return { ok: false, error: "データの取得に失敗しました" };
    }
    const tasks: TaskRow[] = await tasksRes.json();
    const projects: ProjectRow[] = await projectsRes.json();
    const people: PersonRow[] = await peopleRes.json();
    const tags: TagOption[] = await tagsRes.json();
    // 「今日」は、データを取得するたびに、ブラウザで現在時刻から求める（S1 と同じ）
    const today = getTodayInTokyo(new Date());
    return { ok: true, tasks, projects, people, tags, today, includeFinished };
  } catch {
    // サーバーにつながらないときなど。返事が JSON でないときも、ここに来る（LatestRecord と同じ）
    return { ok: false, error: "データの取得に失敗しました" };
  }
}

// ステータスの条件だけを URL の値から決める。
// 完了したタスクも取得するかは、人の一覧を取得する前に決める必要があるため、分けている
function resolveStatus(param: string | null): TaskFilters["status"] {
  const params = {
    status: param,
    assignee: null,
    requester: null,
    due: null,
    tag: null,
  };
  return resolveTaskFilters(params, [], []).status;
}

export default function TasksView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [result, setResult] = useState<LoadResult | null>(null);
  // 登録のあとの取り直しに失敗したときの文。失敗していなければ null
  const [reloadError, setReloadError] = useState<string | null>(null);

  const status = resolveStatus(searchParams.get("status"));
  const includeFinished = needsFinished(status);

  useEffect(() => {
    // すばやく切り替えたとき、古い返事が新しい結果を上書きしないように捨てる
    let ignore = false;
    loadTasks(includeFinished).then((loaded) => {
      if (ignore) return;
      setResult(loaded);
      // 読み込めたら、前の取り直しの失敗の赤字は消す（手元のデータが最新になったため）
      if (loaded.ok) setReloadError(null);
    });
    return () => {
      ignore = true;
    };
  }, [includeFinished]);

  if (result === null) {
    return <p className="p-4 md:p-8">読み込み中…</p>;
  }
  if (!result.ok) {
    return <p className="p-4 md:p-8 text-danger">{result.error}</p>;
  }

  const { tasks, projects, people, tags, today } = result;
  // 完了したタスクを取得している間は true。一覧の場所に「読み込み中…」を出す
  // （手元のデータだけで絞ると、取得が終わるまで「タスクはありません」と出てしまう）
  const waitingFinished = includeFinished && !result.includeFinished;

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
  const filters = resolveTaskFilters(
    {
      status: searchParams.get("status"),
      assignee: searchParams.get("assignee"),
      requester: searchParams.get("requester"),
      due: searchParams.get("due"),
      tag: searchParams.get("tag"),
    },
    people,
    tags,
  );
  const projectTasks = filterByProject(tasks, projectId);
  const rows = sortTaskList(filterTasks(projectTasks, filters, today));
  // ?new=1 のときは登録フォームを出すので、?selected= があっても選択中にしない
  const isNew = searchParams.get("new") === "1";
  const selectedTask = isNew
    ? null
    : resolveSelectedTask(searchParams.get("selected"), projectTasks);
  // 選択中のタスクが、上の絞り込みで一覧から消えているか（一覧を取得している間は判定しない）
  const selectedIsHidden =
    selectedTask !== null && !waitingFinished && !rows.includes(selectedTask);

  // URL のクエリのうち、渡した項目だけを変える（null は項目を外す）。
  // replace は「戻る」の履歴を増やさない。scroll: false は、ページの先頭へのスクロールを止める。
  // searchParams ではなく今の URL から作る（登録を待つ間に変えた絞り込みを、handleCreated が元に戻さないため）
  function replaceQuery(changes: Record<string, string | null>) {
    const params = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) params.delete(key);
      else params.set(key, value);
    }
    const query = params.toString();
    router.replace(query === "" ? "/tasks" : `/tasks?${query}`, {
      scroll: false,
    });
  }

  // 左のプロジェクトのリンク先。上の絞り込みは引き継ぎ、selected と new は引き継がない
  function projectHref(id: number | null): string {
    const params = new URLSearchParams();
    if (id !== null) params.set("project", String(id));
    for (const key of FILTER_KEYS) {
      const value = searchParams.get(key);
      if (value !== null) params.set(key, value);
    }
    const query = params.toString();
    return query === "" ? "/tasks" : `/tasks?${query}`;
  }

  // 一覧を取得し直してから URL を変える。先に URL を変えると、新しいタスクがまだ一覧にないため、
  // 一瞬「タスクを選んでください」が出る
  async function handleCreated(task: CreatedTask) {
    // 登録を待つ間にステータスの欄が変わることがあるので、今の URL から求める
    const currentIncludeFinished = () =>
      needsFinished(
        resolveStatus(
          new URLSearchParams(window.location.search).get("status"),
        ),
      );
    const requested = currentIncludeFinished();
    const loaded = await loadTasks(requested);
    // 取得中に変わったときは、useEffect が取り直すので、この結果は使わない。
    // 失敗したら、今の一覧を残したまま、画面の上に赤字を出す。次に成功したら赤字を消す
    if (requested === currentIncludeFinished()) {
      if (loaded.ok) {
        setResult(loaded);
        setReloadError(null);
      } else {
        setReloadError(RELOAD_ERROR);
      }
    }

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

  // 手元のデータの1件だけを置き換える。一覧を取り直すと、「未完了」の表示中に完了にしたタスクが
  // 手元のデータから消え、詳細が「タスクを選んでください」に変わってしまう
  function handleStatusUpdated(updated: TaskRow) {
    setResult((prev) =>
      prev?.ok
        ? {
            ...prev,
            tasks: prev.tasks.map((t) => (t.id === updated.id ? updated : t)),
          }
        : prev,
    );
  }

  return (
    <main className="p-4 md:p-8 wrap-break-word md:wrap-normal">
      <h1 className="mb-4 text-2xl font-bold">タスク一覧</h1>
      <ReloadError message={reloadError} />

      {/* スマホ（幅 768px 未満）では縦に並べる。順番は、プロジェクト →（登録フォーム）→ 一覧。
          プロジェクトの一覧は横に1行で並べ、この中だけを横に動かせるようにする */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[12rem_1fr_16rem] md:gap-8">
        <nav
          aria-label="プロジェクト"
          className="overflow-x-auto md:overflow-visible"
        >
          <ul className="flex gap-4 whitespace-nowrap md:block md:whitespace-normal">
            <ProjectLink
              href={projectHref(null)}
              label={`すべて（${counts.total}）`}
              selected={projectId === null}
            />
            {projects.map((p) => (
              <ProjectLink
                key={p.id}
                href={projectHref(p.id)}
                label={`${p.name}（${counts.byProject.get(p.id) ?? 0}）`}
                selected={projectId === p.id}
                detailHref={`/projects/${p.id}`}
              />
            ))}
          </ul>
        </nav>

        {/* order-last：スマホで、登録フォームを一覧より上に出すため */}
        <section className="order-last md:order-none">
          {notFound && (
            <p className="mb-2 text-danger">
              指定されたプロジェクトは見つかりません。すべてのタスクを表示しています。
            </p>
          )}
          <button
            type="button"
            className="mb-2 bg-foreground px-4 py-1 text-background"
            onClick={() => replaceQuery({ selected: null, new: "1" })}
          >
            新規登録
          </button>
          <TaskFilterBar
            filters={filters}
            people={people}
            tags={tags}
            onChange={(key, value) => replaceQuery({ [key]: value })}
          />
          {waitingFinished ? (
            <p>読み込み中…</p>
          ) : rows.length === 0 ? (
            <p>タスクはありません</p>
          ) : (
            <>
              <TaskCards
                tasks={rows}
                today={today}
                showProject={projectId === null}
              />
              <TaskTable
                tasks={rows}
                today={today}
                showProject={projectId === null}
                selectedId={selectedTask?.id ?? null}
                onSelect={(id) =>
                  replaceQuery({ selected: String(id), new: null })
                }
              />
            </>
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
          // スマホでは出さない（一覧から S3 へ直接移るため）
          <div className="hidden md:block">
            {selectedIsHidden && (
              <p className="mb-2 text-sm text-muted">
                今の絞り込みでは、一覧に表示されていません
              </p>
            )}
            <TaskDetailPanel
              task={selectedTask}
              today={today}
              onStatusUpdated={handleStatusUpdated}
            />
          </div>
        )}
      </div>
    </main>
  );
}

// 左：プロジェクト一覧の1行
// 名前は絞り込みのリンク。detailHref があれば、横に S7（プロジェクトの画面）へのリンクを出す（「すべて」は出さない）
function ProjectLink({
  href,
  label,
  selected,
  detailHref,
}: {
  href: string;
  label: string;
  selected: boolean;
  detailHref?: string;
}) {
  return (
    <li className="py-1">
      <Link
        href={href}
        className={selected ? "font-bold text-accent" : "hover:underline"}
        aria-current={selected ? "page" : undefined}
      >
        {label}
      </Link>
      {detailHref !== undefined && (
        <Link href={detailHref} className="ml-2 text-sm text-accent underline">
          詳細
        </Link>
      )}
    </li>
  );
}

// 中央：スマホ（幅 768px 未満）で、表の代わりに出すリスト。1件全体が S3 へのリンク
function TaskCards({
  tasks,
  today,
  showProject,
}: {
  tasks: TaskRow[];
  today: string;
  showProject: boolean;
}) {
  return (
    <ul className="border-t md:hidden">
      {tasks.map((task) => (
        <li key={task.id} className="border-b">
          <Link href={`/tasks/${task.id}`} className="block py-3">
            <span className="block">{task.title}</span>
            <span className="mt-1 flex flex-wrap gap-x-3 text-sm text-muted">
              {showProject && <span>{task.project.name}</span>}
              <span>{task.assignee.name}</span>
              {!task.assignee.isMe && (
                <span className="text-accent">依頼中</span>
              )}
              {task.dueDate !== null && (
                <span>期日 {formatDateJa(task.dueDate, today)}</span>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

// 中央：タスク一覧の表（スマホでは隠し、TaskCards を出す）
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
    <table className="hidden w-full text-left md:table">
      <thead>
        <tr className="border-b">
          <th className="py-2 text-muted">タイトル</th>
          {showProject && <th className="py-2 text-muted">プロジェクト</th>}
          <th className="py-2 text-muted">担当者</th>
          <th className="py-2 text-muted">期日</th>
        </tr>
      </thead>
      <tbody>
        {tasks.map((task) => (
          <tr
            key={task.id}
            className={`cursor-pointer border-b ${task.id === selectedId ? "bg-accent/20" : ""}`}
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
                <span className="ml-2 text-sm text-accent">依頼中</span>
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
