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
 * 指定がない・不正・visibleTasks にない id のときは、区別せずに null を返す。
 *
 * 前提：visibleTasks には、今の絞り込みで一覧に出ているタスク（filterByProject のあと）を渡す。
 */
export function resolveSelectedTask<T extends { id: number }>(
  param: string | null,
  visibleTasks: T[],
): T | null {
  if (param === null) return null;
  const id = parseId(param);
  return visibleTasks.find((t) => t.id === id) ?? null;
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
