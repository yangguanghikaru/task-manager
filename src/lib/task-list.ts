import { getEndOfWeek } from "@/lib/date";
import type { TodayTaskStatus } from "@/lib/today-tasks";

/**
 * URL の ?project= の値から、絞り込むプロジェクトを決める。
 * projectId が null のときは「すべて」。指定が不正か、projects にない id なら notFound が true になる。
 *
 * 前提：projects には、進行中のプロジェクトだけを渡す（終了したプロジェクトは notFound になる）。
 */
export function resolveProjectFilter(
  param: string | null,
  projects: { id: number }[],
): { projectId: number | null; notFound: boolean } {
  if (param === null || param === "") {
    return { projectId: null, notFound: false };
  }
  const id = parseId(param);
  if (id !== null && projects.some((p) => p.id === id)) {
    return { projectId: id, notFound: false };
  }
  return { projectId: null, notFound: true };
}

/**
 * URL の ?selected= の値から、選択中のタスクを決める。
 * 指定がない・不正・projectTasks にない id のときは、区別せずに null を返す。
 *
 * 前提：projectTasks には、今のプロジェクトのタスク（filterByProject のあと。上の絞り込みの前）を渡す。
 */
export function resolveSelectedTask<T extends { id: number }>(
  param: string | null,
  projectTasks: T[],
): T | null {
  if (param === null) return null;
  const id = parseId(param);
  return projectTasks.find((t) => t.id === id) ?? null;
}

/** URL の id の文字列を数値にする。先頭が0でない正の整数でなければ null（"01" や "1.0" は不正）。 */
function parseId(param: string): number | null {
  return /^[1-9][0-9]*$/.test(param) ? Number(param) : null;
}

/** プロジェクトで絞り込む。projectId が null なら全件を返す。 */
export function filterByProject<T extends { projectId: number }>(
  tasks: T[],
  projectId: number | null,
): T[] {
  if (projectId === null) return tasks;
  return tasks.filter((t) => t.projectId === projectId);
}

/**
 * 未完了（FINISHED 以外）のタスクを数える。担当者が他人のタスクも数える。
 * - total：未完了の合計。projectIds にないプロジェクトのタスクも含む
 * - byProject：projectIds のすべての id の件数。未完了のタスクがない id は 0
 */
export function countUnfinishedByProject(
  tasks: { projectId: number; status: TodayTaskStatus }[],
  projectIds: number[],
): { total: number; byProject: Map<number, number> } {
  const byProject = new Map<number, number>(projectIds.map((id) => [id, 0]));
  let total = 0;

  for (const task of tasks) {
    if (task.status === "FINISHED") continue;
    total += 1;
    const count = byProject.get(task.projectId);
    if (count !== undefined) byProject.set(task.projectId, count + 1);
  }

  return { total, byProject };
}

/**
 * 期日の昇順に並べた、新しい配列を返す（元の配列は変えない）。
 * 期日なしは末尾。期日が同じ（期日なし同士も含む）なら id の小さい順。
 * "YYYY-MM-DD" は、文字列の大小がそのまま日付の前後になる（ADR-015）。
 */
export function sortTaskList<T extends { id: number; dueDate: string | null }>(
  tasks: T[],
): T[] {
  return [...tasks].sort((a, b) => {
    if (a.dueDate === b.dueDate) return a.id - b.id;
    if (a.dueDate === null) return 1;
    if (b.dueDate === null) return -1;
    return a.dueDate < b.dueDate ? -1 : 1;
  });
}

// URL の ?status= と ?due= で有効な値（大文字小文字を区別する）
const STATUS_PARAMS = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "PENDING_CONFIRMATION",
  "FINISHED",
  "ALL",
] as const;
const DUE_PARAMS = ["overdue", "today", "week", "none"] as const;

// S2 の上の絞り込みの条件。null は「すべて」
export type TaskFilters = {
  status: "UNFINISHED" | "ALL" | TodayTaskStatus; // UNFINISHED：未完了すべて／ALL：完了も含むすべて
  assigneeId: number | null;
  requesterId: number | "NONE" | null; // NONE：依頼者なし
  due: (typeof DUE_PARAMS)[number] | null;
  tag: TagFilter;
};

// 技術タグの条件。数値はタグの id、NONE はタグなし、null は「すべて」（S2 と S4 で共通）
export type TagFilter = number | "NONE" | null;

/**
 * URL の値から、S2 の上の絞り込みの条件を決める。
 * 正しくない値はエラーにせず、その項目だけ初期値（status は UNFINISHED、ほかは null）に戻す。
 * 担当者には自分も選べるが、依頼者には自分を選べない。
 */
export function resolveTaskFilters(
  params: {
    status: string | null;
    assignee: string | null;
    requester: string | null;
    due: string | null;
    tag: string | null;
  },
  people: { id: number; isMe: boolean }[],
  tags: { id: number }[],
): TaskFilters {
  const others = people.filter((p) => !p.isMe);
  return {
    status: STATUS_PARAMS.find((s) => s === params.status) ?? "UNFINISHED",
    assigneeId: findPersonId(params.assignee, people),
    requesterId:
      params.requester === "none"
        ? "NONE"
        : findPersonId(params.requester, others),
    due: DUE_PARAMS.find((d) => d === params.due) ?? null,
    tag: resolveTagFilter(params.tag, tags),
  };
}

/**
 * URL の ?tag= の値から、技術タグの条件を決める（S2 と S4 で共通）。
 * none はタグなし。tags にあるタグの id ならその id。それ以外（不正・ないタグ）は null（すべて）
 */
export function resolveTagFilter(
  param: string | null,
  tags: { id: number }[],
): TagFilter {
  if (param === "none") return "NONE";
  if (param === null) return null;
  const id = parseId(param);
  return tags.some((t) => t.id === id) ? id : null;
}

/** タスクのタグが、技術タグの条件を満たすか（S2 と S4 で共通） */
export function matchesTagFilter(
  tags: { id: number }[],
  filter: TagFilter,
): boolean {
  if (filter === null) return true;
  if (filter === "NONE") return tags.length === 0;
  return tags.some((t) => t.id === filter);
}

/** URL の id が people にいる人ならその id を、そうでなければ null を返す。 */
function findPersonId(
  param: string | null,
  people: { id: number }[],
): number | null {
  if (param === null) return null;
  const id = parseId(param);
  return people.some((p) => p.id === id) ? id : null;
}

/**
 * 条件をすべて満たすタスクを、元の順のまま返す（元の配列は変えない）。
 * 期日の条件は期日だけで判定し、ステータスは見ない（完了したタスクも期限切れに入る）。
 *
 * 前提：today は正しい日付の文字列（getTodayInTokyo の結果など）。この関数では入力チェックをしない。
 */
export function filterTasks<
  T extends {
    status: TodayTaskStatus;
    dueDate: string | null;
    assignee: { id: number };
    requester: { id: number } | null;
    tags: { id: number }[];
  },
>(tasks: T[], filters: TaskFilters, today: string): T[] {
  const { status, assigneeId, requesterId, due, tag } = filters;
  return tasks.filter(
    (t) =>
      matchesStatus(t.status, status) &&
      (assigneeId === null || t.assignee.id === assigneeId) &&
      matchesRequester(t.requester, requesterId) &&
      matchesDue(t.dueDate, due, today) &&
      matchesTagFilter(t.tags, tag),
  );
}

function matchesStatus(
  status: TodayTaskStatus,
  filter: TaskFilters["status"],
): boolean {
  if (filter === "ALL") return true;
  if (filter === "UNFINISHED") return status !== "FINISHED";
  return status === filter;
}

function matchesRequester(
  requester: { id: number } | null,
  filter: TaskFilters["requesterId"],
): boolean {
  if (filter === null) return true;
  if (filter === "NONE") return requester === null;
  return requester?.id === filter;
}

// 期間の決め方は、S1（classifyTodayTasks）と同じ
function matchesDue(
  dueDate: string | null,
  filter: TaskFilters["due"],
  today: string,
): boolean {
  if (filter === null) return true;
  if (filter === "none") return dueDate === null;
  if (dueDate === null) return false;
  if (filter === "overdue") return dueDate < today;
  if (filter === "today") return dueDate === today;
  return today < dueDate && dueDate <= getEndOfWeek(today); // week
}

/** 完了したタスクを API から取ってくる必要があるか（GET /api/tasks の includeFinished）。 */
export function needsFinished(status: TaskFilters["status"]): boolean {
  return status === "FINISHED" || status === "ALL";
}
