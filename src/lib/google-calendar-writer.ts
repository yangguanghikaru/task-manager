// 個人のタスクを、Google カレンダーの専用カレンダーへ書き込む同期の手順（ADR-028）。
// 何を作る・直す・消すかは google-calendar-sync.ts の純粋な関数で決め、ここでは DB を読み、Google を呼び、結果を記録する。
// トークンは console にも、返す値にも、lastSyncError にも入れない（lastSyncError には HTTP の status だけを書く）
import { prisma } from "@/lib/prisma";
import {
  createSerialRunner,
  planFullSync,
  planTaskSync,
  toSyncedEvent,
  type SyncedEvent,
  type SyncPlan,
  type TaskForSync,
} from "@/lib/google-calendar-sync";
import {
  deleteEvent,
  insertEvent,
  listEvents,
  updateEvent,
} from "@/lib/google-client";
import { openGoogleSession } from "@/lib/google-session";
import { withSyncLock, type SyncClock } from "@/lib/google-sync-lock";

// GoogleAccount は1行だけ持つ（id は常に 1）
const ACCOUNT_ID = 1;

export const SYNC_NOT_CONNECTED = "Google と連携していません";

// ロックを待つ時間。「今すぐ同期」は画面の前で待っているので、短くする
const TASK_LOCK_WAIT_MS = 60_000;
const ALL_LOCK_WAIT_MS = 20_000;

const TASK_LOCK_FAILED =
  "ほかの同期が終わらず、Google カレンダーに反映できませんでした";
const ALL_LOCK_FAILED =
  "ほかの同期が動いています。少し待ってから、もう一度試してください";

function syncFailedMessage(status: number): string {
  return status === 0
    ? "Google カレンダーへの同期に失敗しました（通信できません）"
    : `Google カレンダーへの同期に失敗しました（status ${status}）`;
}

// 同期を1本ずつ流す（モジュールに1つだけ持つ。同時に走ると予定が重なるおそれがあるため）。
// 同じサーバーの中の順番待ちは、ここで済む。ほかのサーバーとの重なりは、DB のロック（withSyncLock）で防ぐ
const runSerially = createSerialRunner();

// タスクを、同期に要る形で読むときの select
const TASK_FOR_SYNC_SELECT = {
  id: true,
  title: true,
  status: true,
  dueDate: true,
  project: { select: { name: true, category: true } },
} as const;

function toTaskForSync(task: {
  id: number;
  title: string;
  status: TaskForSync["status"];
  dueDate: string | null;
  project: { name: string; category: TaskForSync["projectCategory"] };
}): TaskForSync {
  return {
    id: task.id,
    title: task.title,
    status: task.status,
    dueDate: task.dueDate,
    projectName: task.project.name,
    projectCategory: task.project.category,
  };
}

// 同期の結果を記録する。行がなければ何もしない（updateMany は、行がなくても例外にならない）
async function recordSuccess(startError: string | null): Promise<void> {
  await prisma.googleAccount.updateMany({
    where: { id: ACCOUNT_ID },
    data: { lastSyncAt: new Date() },
  });
  if (startError === null) return;
  // 消すのは、同期を始めたときに残っていた失敗だけ。同期している間に、ほかの処理が書いた失敗は残す
  await prisma.googleAccount.updateMany({
    where: { id: ACCOUNT_ID, lastSyncError: startError },
    data: { lastSyncError: null },
  });
}

async function recordError(message: string): Promise<void> {
  await prisma.googleAccount.updateMany({
    where: { id: ACCOUNT_ID },
    data: { lastSyncError: message },
  });
}

type Session =
  | { kind: "not_connected" }
  | { kind: "failed"; error: string }
  | { kind: "ready"; accessToken: string; calendarId: string };

/**
 * 同期を始める準備（google-session.ts の openGoogleSession を使う）。
 * invalid_grant の記録は openGoogleSession が行う。アクセストークンを取れなかったときは、
 * 同期の失敗として lastSyncError に書く（読み取りでは書かないので、ここで行う）
 */
async function openSession(): Promise<Session> {
  const session = await openGoogleSession();
  switch (session.kind) {
    case "not_connected":
    case "ready":
      return session;
    case "invalid":
      return { kind: "failed", error: session.error };
    case "token_failed": {
      const error = syncFailedMessage(session.status);
      await recordError(error);
      return { kind: "failed", error };
    }
  }
}

// 予定を一覧して、同期に要る形にする。id のない項目は捨てる
async function readEvents(
  accessToken: string,
  calendarId: string,
  taskId?: number,
): Promise<
  { ok: true; events: SyncedEvent[] } | { ok: false; status: number }
> {
  const result = await listEvents(
    accessToken,
    calendarId,
    taskId === undefined ? undefined : String(taskId),
  );
  if (!result.ok) return result;
  const events = result.items
    .map(toSyncedEvent)
    .filter((e): e is SyncedEvent => e !== null);
  return { ok: true, events };
}

const isSuccess = (status: number) => status >= 200 && status < 300;

/**
 * 計画を、作る → 直す → 消すの順に実行する。途中で失敗したら、残りはやめて status を返す
 */
async function applyPlan(
  accessToken: string,
  calendarId: string,
  plan: SyncPlan,
): Promise<{ ok: true } | { ok: false; status: number }> {
  for (const body of plan.create) {
    const r = await insertEvent(accessToken, calendarId, body);
    if (!isSuccess(r.status)) return { ok: false, status: r.status };
  }
  for (const { eventId, body } of plan.update) {
    const r = await updateEvent(accessToken, calendarId, eventId, body);
    if (!isSuccess(r.status)) return { ok: false, status: r.status };
  }
  for (const eventId of plan.delete) {
    const r = await deleteEvent(accessToken, calendarId, eventId);
    if (!isSuccess(r.status)) return { ok: false, status: r.status };
  }
  return { ok: true };
}

export type SyncAllResult =
  | { ok: true; created: number; updated: number; deleted: number }
  | { ok: false; reason: "not_connected" | "failed"; error: string };

/**
 * 全件の合わせ直しの中身。DB を正として、専用カレンダーの全予定と比べ、結果を記録する。
 * 準備（openSession）・runSerially・ロックは、呼ぶ側（syncTask・syncAll）で行う。
 * startError は、ロックを取ったあとに読んだ lastSyncError
 */
async function syncAllEvents(
  accessToken: string,
  calendarId: string,
  startError: string | null,
): Promise<SyncAllResult> {
  const tasks = await prisma.task.findMany({ select: TASK_FOR_SYNC_SELECT });
  const listed = await readEvents(accessToken, calendarId);
  if (!listed.ok) {
    const error = syncFailedMessage(listed.status);
    await recordError(error);
    return { ok: false, reason: "failed", error };
  }

  const plan = planFullSync(tasks.map(toTaskForSync), listed.events);
  const applied = await applyPlan(accessToken, calendarId, plan);
  if (!applied.ok) {
    const error = syncFailedMessage(applied.status);
    await recordError(error);
    return { ok: false, reason: "failed", error };
  }
  await recordSuccess(startError);
  return {
    ok: true,
    created: plan.create.length,
    updated: plan.update.length,
    deleted: plan.delete.length,
  };
}

// 前の同期の失敗の文。残っていなければ null
async function readSyncError(): Promise<string | null> {
  const account = await prisma.googleAccount.findUnique({
    where: { id: ACCOUNT_ID },
    select: { lastSyncError: true },
  });
  return account?.lastSyncError ?? null;
}

/**
 * 1件のタスクを同期する（保存・削除のあと）。連携していなければ何もしない（エラーも書かない）。
 * 前の失敗が残っているときは、1件ではなく全件を合わせ直す。1件だけ成功して失敗の文を消すと、
 * 前に失敗したタスクが Google に反映されていないことが分からなくなるため。
 * 待ってもロックが取れなければ、失敗として書く（次の同期で、全件を合わせ直す）
 */
export function syncTask(taskId: number, clock?: SyncClock): Promise<void> {
  return runSerially(async () => {
    const session = await openSession();
    if (session.kind !== "ready") return;

    const result = await withSyncLock(
      TASK_LOCK_WAIT_MS,
      () => syncTaskEvents(session.accessToken, session.calendarId, taskId),
      clock,
    );
    if (!result.locked) await recordError(TASK_LOCK_FAILED);
  });
}

// 1件の同期の中身。準備（openSession）・runSerially・ロックは、syncTask で行う
async function syncTaskEvents(
  accessToken: string,
  calendarId: string,
  taskId: number,
): Promise<void> {
  const startError = await readSyncError();
  if (startError !== null) {
    // syncAll は呼ばない（runSerially が入れ子になり、互いに待って終わらなくなる）
    await syncAllEvents(accessToken, calendarId, startError);
    return;
  }

  // なければ null（削除した）
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: TASK_FOR_SYNC_SELECT,
  });
  const listed = await readEvents(accessToken, calendarId, taskId);
  if (!listed.ok) {
    await recordError(syncFailedMessage(listed.status));
    return;
  }

  const plan = planTaskSync(
    taskId,
    task === null ? null : toTaskForSync(task),
    listed.events,
  );
  const applied = await applyPlan(accessToken, calendarId, plan);
  if (!applied.ok) {
    await recordError(syncFailedMessage(applied.status));
    return;
  }
  await recordSuccess(startError);
}

/**
 * syncTask を呼び、例外が出ても外へ出さずに lastSyncError に書く（after() の中で使う）
 */
export async function syncTaskSafely(taskId: number): Promise<void> {
  try {
    await syncTask(taskId);
  } catch (e) {
    // 例外の文に何が入るか分からないので、種類の名前だけを出す
    console.error(
      `[google/sync] タスク ${taskId} の同期で予期しない誤り（${e instanceof Error ? e.name : "unknown"}）`,
    );
    try {
      await recordError(
        "Google カレンダーへの同期に失敗しました（予期しない誤り）",
      );
    } catch {
      // 記録もできないときは、あきらめる（タスクの保存はもう終わっている）
    }
  }
}

/**
 * 全件を合わせ直す（S6 の「今すぐ同期」）。
 * 待ってもロックが取れなければ、失敗を返すだけで、lastSyncError には書かない（押した人に、その場で伝わるため）
 */
export function syncAll(clock?: SyncClock): Promise<SyncAllResult> {
  return runSerially(async (): Promise<SyncAllResult> => {
    const session = await openSession();
    if (session.kind === "not_connected") {
      return { ok: false, reason: "not_connected", error: SYNC_NOT_CONNECTED };
    }
    if (session.kind === "failed") {
      return { ok: false, reason: "failed", error: session.error };
    }
    const result = await withSyncLock(
      ALL_LOCK_WAIT_MS,
      async () =>
        syncAllEvents(
          session.accessToken,
          session.calendarId,
          await readSyncError(),
        ),
      clock,
    );
    return result.locked
      ? result.value
      : { ok: false, reason: "failed", error: ALL_LOCK_FAILED };
  });
}
