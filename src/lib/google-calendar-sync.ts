// 個人のタスクを Google カレンダーの専用カレンダーへ書くときの、判定と予定の形と、作る・直す・消すの決め方（ADR-028）。
// Prisma も fetch も使わない。Google との通信と DB の読み書きは、呼び出し元が行う
import { addDays } from "@/lib/date";
import type { ProjectCategoryValue } from "@/lib/master-validation";
import type { TodayTaskStatus } from "@/lib/today-tasks";

// 同期に要るタスクの項目
export type TaskForSync = {
  id: number;
  title: string;
  status: TodayTaskStatus;
  dueDate: string | null; // 期日 "YYYY-MM-DD"（ADR-015）
  projectName: string;
  projectCategory: ProjectCategoryValue;
};

// 専用カレンダーにある予定を、同期に要る形にしたもの
export type SyncedEvent = {
  eventId: string;
  // 予定の extendedProperties.private.taskId。アプリが作っていない予定には、ないので null
  taskId: string | null;
  summary: string;
  startDate: string | null; // start.date（終日でない予定は null）
  endDate: string | null; // end.date（終日でない予定は null）
};

// Google へ送る予定の本文（終日の予定）
export type EventBody = {
  summary: string;
  start: { date: string };
  end: { date: string };
  extendedProperties: { private: { taskId: string } };
};

// 作る・直す・消すの計画。delete は予定の ID（eventId）
export type SyncPlan = {
  create: EventBody[];
  update: { eventId: string; body: EventBody }[];
  delete: string[];
};

/**
 * 専用カレンダーに書くタスクか。区分が個人で、完了でなく、期日があるとき true（ADR-028）。
 * 業務のタスクは、会社のデータを外へ出さないため書かない
 */
export function isSyncTarget(task: TaskForSync): boolean {
  return (
    task.projectCategory === "PERSONAL" &&
    task.status !== "FINISHED" &&
    task.dueDate !== null
  );
}

/**
 * タスクの予定の本文を作る。期日の日の終日の予定で、題名は「タスク名（プロジェクト名）」。
 * Google の end は含まない（exclusive）ので、end.date は期日の翌日にする。
 *
 * 前提：isSyncTarget が true のタスク（dueDate が null でない）。この関数では確かめない
 */
export function buildEventBody(task: TaskForSync): EventBody {
  const dueDate = task.dueDate as string;
  return {
    summary: `${task.title}（${task.projectName}）`,
    start: { date: dueDate },
    end: { date: addDays(dueDate, 1) },
    extendedProperties: { private: { taskId: String(task.id) } },
  };
}

/**
 * 1つのタスクについて、そのタスクの予定（events）をどうするかを決める。
 * - 書く対象で予定がない → 作る
 * - 書く対象で予定がある → 1つ目を残し、内容が違えば直す。2つ目以降は消す（重なりを消す）
 * - 書く対象でない（task が null のときを含む）→ 全部消す
 */
function planForTask(
  task: TaskForSync | null,
  events: SyncedEvent[],
): SyncPlan {
  const plan: SyncPlan = { create: [], update: [], delete: [] };

  if (task === null || !isSyncTarget(task)) {
    plan.delete = events.map((e) => e.eventId);
    return plan;
  }

  const body = buildEventBody(task);
  const [first, ...rest] = events;
  if (first === undefined) {
    plan.create.push(body);
    return plan;
  }

  const same =
    first.summary === body.summary &&
    first.startDate === body.start.date &&
    first.endDate === body.end.date;
  if (!same) {
    plan.update.push({ eventId: first.eventId, body });
  }
  plan.delete = rest.map((e) => e.eventId);
  return plan;
}

/**
 * 保存・削除したあとの、1件だけの同期の計画を決める（ADR-028）。
 * task は削除したときは null。events のうち、taskId が String(taskId) の予定だけを扱い、ほかは無視する
 */
export function planTaskSync(
  taskId: number,
  task: TaskForSync | null,
  events: SyncedEvent[],
): SyncPlan {
  const key = String(taskId);
  return planForTask(
    task,
    events.filter((e) => e.taskId === key),
  );
}

/**
 * 「今すぐ同期」の、全件の合わせ直しの計画を決める（ADR-028）。DB（tasks）を正とする。
 * - 各タスクは planTaskSync と同じ決め方（create はタスクの id の小さい順）
 * - taskId があるのに、tasks に同じ id のタスクがない予定（削除したタスクの予定）は消す
 * - taskId がない予定（アプリが作っていない予定）は残す
 */
export function planFullSync(
  tasks: TaskForSync[],
  events: SyncedEvent[],
): SyncPlan {
  // 予定を taskId ごとにまとめる（events の並びのまま）。taskId がない予定は入れない
  const eventsByTaskId = new Map<string, SyncedEvent[]>();
  for (const e of events) {
    if (e.taskId === null) continue;
    const list = eventsByTaskId.get(e.taskId);
    if (list === undefined) {
      eventsByTaskId.set(e.taskId, [e]);
    } else {
      list.push(e);
    }
  }

  const plan: SyncPlan = { create: [], update: [], delete: [] };
  const sorted = [...tasks].sort((a, b) => a.id - b.id);
  for (const task of sorted) {
    const key = String(task.id);
    const taskPlan = planForTask(task, eventsByTaskId.get(key) ?? []);
    eventsByTaskId.delete(key);
    plan.create.push(...taskPlan.create);
    plan.update.push(...taskPlan.update);
    plan.delete.push(...taskPlan.delete);
  }

  // 残った予定は、tasks にないタスクの予定なので消す
  for (const orphans of eventsByTaskId.values()) {
    plan.delete.push(...orphans.map((e) => e.eventId));
  }
  return plan;
}

// JSON を読んだ値から、オブジェクトの項目を取り出す。オブジェクトでなければ undefined
function field(value: unknown, key: string): unknown {
  if (typeof value !== "object" || value === null) return undefined;
  return (value as Record<string, unknown>)[key];
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/**
 * events.list の1件（JSON を読んだ値）を、同期に要る形にする。
 * id が文字列でなければ null（呼ぶ側で捨てる）。終日でない予定は startDate・endDate が null
 */
export function toSyncedEvent(item: unknown): SyncedEvent | null {
  const eventId = field(item, "id");
  if (typeof eventId !== "string") return null;
  return {
    eventId,
    taskId: stringOrNull(
      field(field(field(item, "extendedProperties"), "private"), "taskId"),
    ),
    summary: stringOrNull(field(item, "summary")) ?? "",
    startDate: stringOrNull(field(field(item, "start"), "date")),
    endDate: stringOrNull(field(field(item, "end"), "date")),
  };
}

/**
 * 渡した処理を1本ずつ流す関数を返す（同期が同時に走らないようにする。ADR-028）。
 * 前に渡した処理が終わってから（成功でも失敗でも）次を始め、その処理の結果を返す
 */
export function createSerialRunner(): <T>(fn: () => Promise<T>) => Promise<T> {
  // 最後に渡した処理の終わり。失敗しても次を止めないよう、結果は捨てて成功の形にしておく
  let tail: Promise<void> = Promise.resolve();
  return <T>(fn: () => Promise<T>): Promise<T> => {
    const result = tail.then(fn);
    tail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  };
}
