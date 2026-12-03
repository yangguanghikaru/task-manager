// タスクの入力チェックのうち、DB を使わずに判定できるもの（Prisma を import しない）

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
