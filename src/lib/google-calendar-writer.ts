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
  refreshAccessToken,
  updateEvent,
} from "@/lib/google-client";
import { readGoogleConfig } from "@/lib/google-account";
import { isInvalidGrant, parseTokenResponse } from "@/lib/google-oauth";

// GoogleAccount は1行だけ持つ（id は常に 1）
const ACCOUNT_ID = 1;

export const SYNC_NOT_CONNECTED = "Google と連携していません";
const SYNC_INVALID_GRANT =
  "Google との連携が切れました。設定から再連携してください";

function syncFailedMessage(status: number): string {
  return status === 0
    ? "Google カレンダーへの同期に失敗しました（通信できません）"
    : `Google カレンダーへの同期に失敗しました（status ${status}）`;
}

// 同期を1本ずつ流す（モジュールに1つだけ持つ。同時に走ると予定が重なるおそれがあるため）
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
async function recordSuccess(): Promise<void> {
  await prisma.googleAccount.updateMany({
    where: { id: ACCOUNT_ID },
    data: { lastSyncAt: new Date(), lastSyncError: null },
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
 * 同期を始める準備。連携していて（refreshToken と calendarId があり、切れていない）、
 * アクセストークンを取り直せたら ready。invalid_grant なら、切れた日時を記録して failed
 */
async function openSession(): Promise<Session> {
  const config = readGoogleConfig();
  const account = await prisma.googleAccount.findUnique({
    where: { id: ACCOUNT_ID },
    select: { refreshToken: true, calendarId: true, invalidAt: true },
  });
  if (
    config === null ||
    account === null ||
    account.refreshToken === null ||
    account.calendarId === null ||
    account.invalidAt !== null
  ) {
    return { kind: "not_connected" };
  }

  const response = await refreshAccessToken(config, account.refreshToken);
  if (isInvalidGrant(response.json)) {
    await prisma.googleAccount.update({
      where: { id: ACCOUNT_ID },
      data: { invalidAt: new Date(), lastSyncError: SYNC_INVALID_GRANT },
    });
    return { kind: "failed", error: SYNC_INVALID_GRANT };
  }
  const token = parseTokenResponse(response.json);
  if (response.status !== 200 || !token.ok) {
    const error = syncFailedMessage(response.status);
    await recordError(error);
    return { kind: "failed", error };
  }
  return {
    kind: "ready",
    accessToken: token.accessToken,
    calendarId: account.calendarId,
  };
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

/**
 * 1件のタスクを同期する（保存・削除のあと）。連携していなければ何もしない（エラーも書かない）
 */
export function syncTask(taskId: number): Promise<void> {
  return runSerially(async () => {
    const session = await openSession();
    if (session.kind !== "ready") return;

    // なければ null（削除した）
    const task = await prisma.task.findUnique({
      where: { id: taskId },
      select: TASK_FOR_SYNC_SELECT,
    });
    const listed = await readEvents(
      session.accessToken,
      session.calendarId,
      taskId,
    );
    if (!listed.ok) {
      await recordError(syncFailedMessage(listed.status));
      return;
    }

    const plan = planTaskSync(
      taskId,
      task === null ? null : toTaskForSync(task),
      listed.events,
    );
    const applied = await applyPlan(
      session.accessToken,
      session.calendarId,
      plan,
    );
    if (!applied.ok) {
      await recordError(syncFailedMessage(applied.status));
      return;
    }
    await recordSuccess();
  });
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

export type SyncAllResult =
  | { ok: true; created: number; updated: number; deleted: number }
  | { ok: false; reason: "not_connected" | "failed"; error: string };

/**
 * 全件を合わせ直す（S6 の「今すぐ同期」）。DB を正として、専用カレンダーの全予定と比べる
 */
export function syncAll(): Promise<SyncAllResult> {
  return runSerially(async (): Promise<SyncAllResult> => {
    const session = await openSession();
    if (session.kind === "not_connected") {
      return { ok: false, reason: "not_connected", error: SYNC_NOT_CONNECTED };
    }
    if (session.kind === "failed") {
      return { ok: false, reason: "failed", error: session.error };
    }

    const tasks = await prisma.task.findMany({ select: TASK_FOR_SYNC_SELECT });
    const listed = await readEvents(session.accessToken, session.calendarId);
    if (!listed.ok) {
      const error = syncFailedMessage(listed.status);
      await recordError(error);
      return { ok: false, reason: "failed", error };
    }

    const plan = planFullSync(tasks.map(toTaskForSync), listed.events);
    const applied = await applyPlan(
      session.accessToken,
      session.calendarId,
      plan,
    );
    if (!applied.ok) {
      const error = syncFailedMessage(applied.status);
      await recordError(error);
      return { ok: false, reason: "failed", error };
    }
    await recordSuccess();
    return {
      ok: true,
      created: plan.create.length,
      updated: plan.update.length,
      deleted: plan.delete.length,
    };
  });
}
