// タスクの登録フォーム（S2 の TaskForm）と編集フォーム（S3 の TaskEditForm）で使う計算（React と Prisma を import しない）

/** 編集フォームの値。select と input に合わせて、すべて文字列で持つ（空 = なし） */
export type TaskFormValues = {
  title: string;
  projectId: string;
  kind: string;
  fixOfId: string;
  status: string;
  assigneeId: string;
  requesterId: string;
  requestedDate: string;
  dueDate: string;
  followUpDate: string;
  sourceUrl: string;
};

const toIdOrNull = (value: string) => (value === "" ? null : Number(value));

/**
 * タスクの編集（PATCH /api/tasks/[id]）で送る中身を作る。今の値（initial）から変えた項目だけを入れる（空なら、変えた項目はない）。
 * - title と sourceUrl は、前後の空白を除いて比べる（API が trim するため）。title は入力のまま送る
 * - 修正元は、種類が修正のときに変えたとき、またはプロジェクトを変えて空になったときだけ送る。
 *   種類を修正以外にしても、修正元の値は残す（作者の決定）ので、そのときは送らない
 */
export function buildTaskPatch(
  initial: TaskFormValues,
  form: TaskFormValues,
): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  if (form.title.trim() !== initial.title) patch.title = form.title;

  const projectChanged = form.projectId !== initial.projectId;
  if (projectChanged) patch.projectId = Number(form.projectId);
  if (form.kind !== initial.kind) patch.kind = form.kind;
  if (
    form.fixOfId !== initial.fixOfId &&
    (form.kind === "FIX" || (projectChanged && form.fixOfId === ""))
  ) {
    patch.fixOfId = toIdOrNull(form.fixOfId);
  }
  if (form.status !== initial.status) patch.status = form.status;
  if (form.assigneeId !== initial.assigneeId) {
    patch.assigneeId = Number(form.assigneeId);
  }
  if (form.requesterId !== initial.requesterId) {
    patch.requesterId = toIdOrNull(form.requesterId);
  }
  for (const key of ["requestedDate", "dueDate", "followUpDate"] as const) {
    if (form[key] !== initial[key]) patch[key] = form[key] || null;
  }
  const url = form.sourceUrl.trim();
  if (url !== initial.sourceUrl) patch.sourceUrl = url === "" ? null : url;
  return patch;
}

/**
 * 修正元の選択肢：選んでいるプロジェクト（projectId。空なら選んでいない）のタスクを、新しい順に並べた新しい配列を返す。
 * 完了したタスクも含む。excludeId を渡したら、そのタスク（編集しているタスク自身）を外す。
 * API は期日の順で返すので、作成日時の降順（同じなら id の降順）に並べ直す。createdAt は ISO 形式の文字列なので、文字列のまま比べる
 */
export function fixOfCandidates<
  T extends { id: number; projectId: number; createdAt: string },
>(tasks: readonly T[], projectId: string, excludeId?: number): T[] {
  if (projectId === "") return [];
  return tasks
    .filter((t) => String(t.projectId) === projectId && t.id !== excludeId)
    .sort((a, b) =>
      a.createdAt === b.createdAt
        ? b.id - a.id
        : a.createdAt < b.createdAt
          ? 1
          : -1,
    );
}
