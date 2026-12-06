// タスクの入力チェックのうち、DB を使わずに判定できるもの（Prisma を import しない）

import { isValidDateString, MIN_YEAR } from "@/lib/date";
import { TASK_KIND_LABELS, type TaskKindValue } from "@/lib/labels";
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

/**
 * タスクの登録で送られた修正元タスクの id（fixOfId）を調べる。
 * - 未指定・null なら null（修正元なし）
 * - 1以上の安全な整数なら、その数
 * - それ以外は undefined（エラー）。文字列の数字は受け付けない（projectId と同じく型を変換しない）
 */
export function parseFixOfId(value: unknown): number | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) {
    return undefined;
  }
  return value;
}

/**
 * 修正元タスクを指定できるかを調べ、できないときはエラー文を返す（できるなら null）。
 * fixOfId を指定したときだけ呼ぶ。種類 → 存在 → プロジェクトの順に調べる。
 * - kind：登録するタスクの種類。修正（FIX）のときだけ指定できる
 * - projectId：登録するタスクのプロジェクト
 * - fixOfProjectId：修正元タスクのプロジェクト。修正元が見つからなければ null
 * 修正元の状態は見ない（完了したタスクも指定できる）。
 */
export function checkFixOf(input: {
  kind: TaskKindValue;
  projectId: number;
  fixOfProjectId: number | null;
}): string | null {
  if (input.kind !== "FIX") {
    return "修正元タスクは、種類が修正のときだけ指定できます";
  }
  if (input.fixOfProjectId === null) {
    return "指定された修正元タスクが存在しません";
  }
  if (input.fixOfProjectId !== input.projectId) {
    return "修正元タスクは、同じプロジェクトのタスクを指定してください";
  }
  return null;
}

/** タスクの登録（POST /api/tasks）で受け取る項目。形を調べ、整えたあとの値 */
export type TaskCreateInput = {
  title: string; // 前後の空白を除いたもの
  projectId: number;
  assigneeId: number | null; // null = 指定なし（route が自分を入れる）
  requesterId: number | null;
  kind: TaskKindValue; // 省略したら NEW
  fixOfId: number | null;
  requestedDate: string | null;
  dueDate: string | null;
  followUpDate: string | null;
  sourceUrl: string | null; // 前後の空白を除き、空なら null
};

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

const TASK_STATUSES: readonly TodayTaskStatus[] = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "PENDING_CONFIRMATION",
  "FINISHED",
];

/** タスクの編集（PATCH /api/tasks/[id]）で変えられる項目。登録の項目に status を足したもの */
// assigneeId は null にできない（登録の null は「指定なし」の意味で、編集では使わない）
export type TaskUpdateFields = Omit<TaskCreateInput, "assigneeId"> & {
  assigneeId: number;
  status: TodayTaskStatus;
};

/** タスクの編集で受け取る中身。送ったキーだけを持つ（省略したキーは変えない） */
export type TaskUpdateInput = Partial<TaskUpdateFields>;

// 項目1つの判定の結果
type Field<T> = { ok: true; value: T } | { ok: false; error: string };

const fieldError = (error: string): Field<never> => ({ ok: false, error });

const isInteger = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value);

const DATE_ERROR = `日付は YYYY-MM-DD の形式で、${MIN_YEAR}年以降の実在する日付を指定してください`;

/**
 * 項目ごとの形の判定（登録と編集で共通）。値を受け取り、整えた値かエラー文を返す。
 * null を受け付けるかは、登録と編集で同じ（title・projectId・assigneeId・kind・status は null 不可）。
 * 省略したときの扱い（登録は初期値、編集は変えない）は、呼ぶ側が決める。
 * キーの順が、調べる順になる（登録の順に、最後に status を足したもの）。
 */
const FIELD_PARSERS: {
  [K in keyof TaskUpdateFields]: (value: unknown) => Field<TaskUpdateFields[K]>;
} = {
  title: (value) => {
    const title = typeof value === "string" ? value.trim() : "";
    return title === ""
      ? fieldError("title は必須です")
      : { ok: true, value: title };
  },
  projectId: (value) =>
    isInteger(value)
      ? { ok: true, value }
      : fieldError("projectId は整数で指定してください"),
  // 担当者は null にできない（requesterId と違う）
  assigneeId: (value) =>
    isInteger(value)
      ? { ok: true, value }
      : fieldError("assigneeId は整数で指定してください"),
  requesterId: (value) => {
    if (value === undefined || value === null) return { ok: true, value: null };
    return isInteger(value)
      ? { ok: true, value }
      : fieldError("requesterId は整数で指定してください");
  },
  // 種類の値の一覧は、表示名の表（TASK_KIND_LABELS）のキーから作る。種類が増えたら、表と一緒に増える
  kind: (value) =>
    typeof value === "string" && Object.keys(TASK_KIND_LABELS).includes(value)
      ? { ok: true, value: value as TaskKindValue }
      : fieldError("kind は NEW / FIX / RESEARCH のどれかで指定してください"),
  fixOfId: (value) => {
    const fixOfId = parseFixOfId(value);
    return fixOfId === undefined
      ? fieldError("fixOfId は正の整数で指定してください")
      : { ok: true, value: fixOfId };
  },
  requestedDate: (value) => parseOptionalDate(value),
  dueDate: (value) => parseOptionalDate(value),
  followUpDate: (value) => parseOptionalDate(value),
  // 依頼元URL：null なら null。前後の空白を除き、空なら null
  sourceUrl: (value) => {
    if (value === undefined || value === null) return { ok: true, value: null };
    if (typeof value !== "string") {
      return fieldError("sourceUrl は文字列で指定してください");
    }
    const trimmed = value.trim();
    return { ok: true, value: trimmed === "" ? null : trimmed };
  },
  status: (value) => {
    const status = TASK_STATUSES.find((s) => s === value);
    return status === undefined
      ? fieldError(
          `status は ${TASK_STATUSES.join(" / ")} のどれかで指定してください`,
        )
      : { ok: true, value: status };
  },
};

// 任意の日付項目：未指定・null なら null。YYYY-MM-DD で、下限の年以降の実在する日付だけ受け付ける
function parseOptionalDate(value: unknown): Field<string | null> {
  if (value === undefined || value === null) return { ok: true, value: null };
  if (typeof value !== "string" || !isValidDateString(value)) {
    return fieldError(DATE_ERROR);
  }
  return { ok: true, value };
}

const UPDATE_KEYS = Object.keys(FIELD_PARSERS) as (keyof TaskUpdateFields)[];
const CREATE_KEYS = UPDATE_KEYS.filter((key) => key !== "status");

// 登録で省略したときの初期値（ここにないキーは、判定の関数が省略を扱う。title と projectId はエラー）
const CREATE_DEFAULTS: Partial<TaskCreateInput> = {
  assigneeId: null, // 指定なし（route が自分を入れる）
  kind: "NEW",
};

const isObject = (body: unknown): body is Record<string, unknown> =>
  typeof body === "object" && body !== null && !Array.isArray(body);

/**
 * タスクを登録するリクエストの中身の形を調べる（DB は見ない）。
 * 形 → title → projectId → assigneeId → requesterId → kind → fixOfId → 日付 → sourceUrl の順に調べ、
 * 正しくないときは、最初に見つかった問題のエラー文を返す。
 * プロジェクト・人・修正元が存在するか、種類と修正元の組み合わせ（checkFixOf）、確認日の判定は、route が行う。
 * 知らないキーは無視する。projectId などは Number.isInteger で調べる（安全な整数かは見ない。fixOfId だけ見る）。
 */
export function validateTaskCreateInput(
  body: unknown,
): Result<TaskCreateInput> {
  if (!isObject(body)) {
    return { ok: false, error: "リクエストの形が正しくありません" };
  }

  const data: Record<string, unknown> = {};
  for (const key of CREATE_KEYS) {
    if (body[key] === undefined && key in CREATE_DEFAULTS) {
      data[key] = CREATE_DEFAULTS[key];
      continue;
    }
    const field = FIELD_PARSERS[key](body[key]);
    if (!field.ok) return field;
    data[key] = field.value;
  }
  return { ok: true, data: data as TaskCreateInput };
}

/**
 * タスクを編集するリクエストの中身の形を調べる（DB は見ない）。
 * 形 → 知らないキー → キーが1つもない → 送ったキーの値（登録と同じ順・同じ規則。最後に status）の順に調べ、
 * 正しくないときは、最初に見つかった問題のエラー文を返す。
 * 送ったキーだけを返す（省略したキーは変えない。初期値は入れない）。
 * DB の今の値と合わせて調べる規則は、checkTaskUpdate が行う。
 */
export function validateTaskUpdateInput(
  body: unknown,
): Result<TaskUpdateInput> {
  if (!isObject(body)) {
    return { ok: false, error: "リクエストの形が正しくありません" };
  }

  const otherKeys = Object.keys(body).filter(
    (key) => !(UPDATE_KEYS as string[]).includes(key),
  );
  if (otherKeys.length > 0) {
    return {
      ok: false,
      error: `変更できない項目が含まれています：${otherKeys.join(", ")}`,
    };
  }
  if (Object.keys(body).length === 0) {
    return { ok: false, error: "変更する項目がありません" };
  }

  const data: Record<string, unknown> = {};
  for (const key of UPDATE_KEYS) {
    if (!(key in body)) continue;
    const field = FIELD_PARSERS[key](body[key]);
    if (!field.ok) return field;
    data[key] = field.value;
  }
  return { ok: true, data: data as TaskUpdateInput };
}

/**
 * タスクの編集を、DB の今の値と合わせた結果で調べ、できないときはエラー文を返す（できるなら null）。
 * 変更後の値は、今の値に、送った値を重ねたもの。次の順に調べる。
 * 1. 修正元
 *    - 送った（null 以外）とき：変更後の種類が修正か → このタスク自身でないか → 存在するか → 変更後のプロジェクトと同じか
 *    - 送らずにプロジェクトを変えたとき：今の修正元が、変更後のプロジェクトと同じか（種類が修正でなくても調べる）
 *    - null を送るのは、種類に関係なくできる。種類だけを修正以外に変えたときは、修正元を残す（作者の決定）
 * 2. 終了したプロジェクト：projectId か status を送ったときだけ、変更後のプロジェクトが終了なら、変更後のステータスは完了だけ
 * 3. 確認日：担当者が自分なら、確認日は入れられない
 * 4. 確認日か期日：担当者が自分以外なら、どちらかが要る
 * このタスクを修正元にしているタスク（fixes）や、修正元の輪は調べない（作者の決定）。
 *
 * - fixOfProjectId：変更後の修正元のプロジェクト（見つからなければ null）。修正元がないときは使わない
 * - nextProjectFinished：変更後のプロジェクトが終了しているか
 */
export function checkTaskUpdate(input: {
  taskId: number;
  current: {
    projectId: number;
    kind: TaskKindValue;
    fixOfId: number | null;
    assigneeId: number;
    dueDate: string | null;
    followUpDate: string | null;
    status: TodayTaskStatus;
  };
  patch: TaskUpdateInput;
  meId: number;
  nextProjectFinished: boolean;
  fixOfProjectId: number | null;
}): string | null {
  const { patch } = input;
  const next = { ...input.current, ...patch };

  // 1. 修正元
  if (patch.fixOfId !== undefined && patch.fixOfId !== null) {
    if (next.kind === "FIX" && patch.fixOfId === input.taskId) {
      return "修正元タスクに、このタスク自身は指定できません";
    }
    const fixOfError = checkFixOf({
      kind: next.kind,
      projectId: next.projectId,
      fixOfProjectId: input.fixOfProjectId,
    });
    if (fixOfError !== null) return fixOfError;
  } else if (
    patch.fixOfId === undefined &&
    patch.projectId !== undefined &&
    next.fixOfId !== null &&
    input.fixOfProjectId !== next.projectId
  ) {
    return "修正元タスクは、同じプロジェクトのタスクを指定してください";
  }

  // 2. 終了したプロジェクト
  if (
    (patch.projectId !== undefined || patch.status !== undefined) &&
    input.nextProjectFinished &&
    next.status !== "FINISHED"
  ) {
    return "終了したプロジェクトのタスクは、完了以外にできません";
  }

  // 3・4. 確認日と期日（登録と同じ判定）
  const dates = {
    assigneeId: next.assigneeId,
    meId: input.meId,
    dueDate: next.dueDate,
    followUpDate: next.followUpDate,
  };
  if (!isFollowUpDateAllowed(dates)) {
    return "担当者が自分のタスクには、確認日を入力できません";
  }
  if (!isValidDelegatedTaskDates(dates)) {
    return "担当者が自分以外のときは、確認日か期日のどちらかを入力してください";
  }
  return null;
}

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
