// タスクの入力チェックのうち、DB を使わずに判定できるもの（Prisma を import しない）

import type { TodayTaskStatus } from "@/lib/today-tasks";

/**
 * 担当者が自分以外のタスクに、確認日か期日の少なくとも一方があるかを判定する。
 * 担当者が自分のタスクは、両方とも空でもよい（true を返す）。
 *
 * 理由：他人に振ったタスクは、確認日（なければ期日の7日前。ADR-016）で S1 の「依頼の確認」に出す。
 * 両方とも空だと、S1 に一度も出ず、見落としてしまうため（docs/screens.md の S1「前提」）。
 */
export function isValidDelegatedTaskDates(input: {
  assigneeId: number;
  meId: number;
  dueDate: string | null;
  followUpDate: string | null;
}): boolean {
  if (input.assigneeId === input.meId) return true;
  return input.dueDate !== null || input.followUpDate !== null;
}

/**
 * 確認日を入力してよいタスクかを判定する。
 * 担当者が自分のタスクに確認日があれば false。確認日がなければ、担当者に関係なく true を返す。
 *
 * 理由：確認日は「他人に振ったタスクを確認する日」で、自分のタスクでは使わないため
 * （docs/requirements.md の5章）。
 */
export function isFollowUpDateAllowed(input: {
  assigneeId: number;
  meId: number;
  followUpDate: string | null;
}): boolean {
  return input.assigneeId !== input.meId || input.followUpDate === null;
}

/**
 * GET /api/tasks の ?includeFinished= の値を読む。
 * 指定がなければ false（完了したタスクを含めない）。"true"・"false" 以外の値は、正しくない値として null を返す。
 */
export function parseIncludeFinished(param: string | null): boolean | null {
  if (param === null || param === "false") return false;
  if (param === "true") return true;
  return null;
}

/**
 * URL のタスクの id（/api/tasks/[id] の [id]）を数値にする。
 * 先頭が0でない正の整数でなければ null（"01" や "1.5" は不正）。
 *
 * 9007199254740991 を超える値も null にする。Number() で正確に表せず、別の id で検索してしまうため
 * （例："9007199254740993" は 9007199254740992 になる）。
 * この点だけ、src/lib/task-list.ts の parseId（DB には送らない）と違う。
 */
export function parseTaskId(param: string): number | null {
  if (!/^[1-9][0-9]*$/.test(param)) return null;
  const id = Number(param);
  return Number.isSafeInteger(id) ? id : null;
}

const TASK_STATUSES: readonly TodayTaskStatus[] = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "PENDING_CONFIRMATION",
  "FINISHED",
];

/**
 * PATCH /api/tasks/[id] のリクエストの中身を調べる。今は status だけを変えられる。
 * 正しくないときは、最初に見つかった問題のエラー文を返す。
 */
export function validateTaskPatch(
  body: unknown,
): { ok: true; status: TodayTaskStatus } | { ok: false; error: string } {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { ok: false, error: "リクエストの形が正しくありません" };
  }

  const otherKeys = Object.keys(body).filter((key) => key !== "status");
  if (otherKeys.length > 0) {
    return {
      ok: false,
      error: `変更できない項目が含まれています：${otherKeys.join(", ")}`,
    };
  }

  if (!("status" in body)) {
    return { ok: false, error: "status は必須です" };
  }

  const status = TASK_STATUSES.find((s) => s === body.status);
  if (status === undefined) {
    return {
      ok: false,
      error: `status は ${TASK_STATUSES.join(" / ")} のどれかで指定してください`,
    };
  }
  return { ok: true, status };
}

/**
 * ステータスを nextStatus に変えたあとの、完了日時を返す。
 * - 完了以外 → 完了：now（docs/requirements.md の5章「完了日時：完了にしたとき自動で入る」）
 * - 完了 → 完了：今の値のまま（変化がないので触らない。null なら null のまま）
 * - 完了以外にする：null（完了から戻したとき、S5 の完了報告に古い完了日時を残さないため）
 */
export function resolveCompletedAt(
  current: { status: TodayTaskStatus; completedAt: Date | null },
  nextStatus: TodayTaskStatus,
  now: Date,
): Date | null {
  if (nextStatus !== "FINISHED") return null;
  return current.status === "FINISHED" ? current.completedAt : now;
}
