import { getEndOfWeek } from "@/lib/date";

// TaskStatus（schema.prisma）と同じ値。Prisma の型は import せず、ここで定義する
export type TodayTaskStatus =
  "NOT_STARTED" | "IN_PROGRESS" | "PENDING_CONFIRMATION" | "FINISHED";

// 振り分けに必要な項目だけを持つ入力の型。項目名は schema.prisma の Task に合わせる
export type TodayTaskInput = {
  id: number;
  dueDate: string | null; // 期日 "YYYY-MM-DD"
  followUpDate: string | null; // 確認日 "YYYY-MM-DD"
  assigneeId: number; // 担当者（schema では必須）
  status: TodayTaskStatus;
};

// S1 の5つの箱
export type TodayBuckets<T> = {
  overdue: T[]; // 期限切れ
  today: T[]; // 今日
  thisWeek: T[]; // 今週（明日〜今週の日曜日）
  noDueDate: T[]; // 期日未設定
  toConfirm: T[]; // 依頼の確認
};

// 日付の文字列を昇順で比べ、同じなら id の小さい順にする比較関数を作る。
// "YYYY-MM-DD" は、文字列の大小がそのまま日付の前後になる（ADR-015）
function byDateThenId<T extends TodayTaskInput>(
  getDate: (task: T) => string,
): (a: T, b: T) => number {
  return (a, b) => {
    const da = getDate(a);
    const db = getDate(b);
    if (da !== db) return da < db ? -1 : 1;
    return a.id - b.id;
  };
}

// 「確認する日」と、それが確認日・期日のどちらから来たか
export type ConfirmDate = {
  source: "followUpDate" | "dueDate";
  date: string; // "YYYY-MM-DD"
};

/**
 * 依頼の確認で使う「確認する日」を返す。確認日があれば確認日、なければ期日。
 * どちらもなければ null。
 * 振り分け・並べ替え（classifyTodayTasks）と、画面のラベル表示の両方で使い、
 * 「確認日がなければ期日」の考え方を1か所にまとめる。
 */
export function getConfirmDate(
  task: Pick<TodayTaskInput, "dueDate" | "followUpDate">,
): ConfirmDate | null {
  if (task.followUpDate !== null) {
    return { source: "followUpDate", date: task.followUpDate };
  }
  if (task.dueDate !== null) {
    return { source: "dueDate", date: task.dueDate };
  }
  return null;
}

function confirmDateOf(task: TodayTaskInput): string | null {
  return getConfirmDate(task)?.date ?? null;
}

/**
 * S1（今日の画面）の箱に、タスクを振り分ける。
 *
 * - 受け取ったオブジェクトを、コピーせずにそのまま箱に入れる
 * - 完了（FINISHED）のタスクは、どの箱にも入れない
 * - 担当者が自分のタスクは期日で、自分以外のタスクは確認する日で振り分ける
 * - 日付は "YYYY-MM-DD" の文字列どうしで比べる（Date に変換しない）
 *
 * today は正しい日付の文字列（getTodayInTokyo の結果など）である前提。
 */
export function classifyTodayTasks<T extends TodayTaskInput>(
  tasks: T[],
  meId: number,
  today: string,
): TodayBuckets<T> {
  const endOfWeek = getEndOfWeek(today);
  const buckets: TodayBuckets<T> = {
    overdue: [],
    today: [],
    thisWeek: [],
    noDueDate: [],
    toConfirm: [],
  };

  for (const task of tasks) {
    if (task.status === "FINISHED") continue;

    if (task.assigneeId === meId) {
      // 自分の作業：期日で振り分ける
      const due = task.dueDate;
      if (due === null) {
        buckets.noDueDate.push(task);
      } else if (due < today) {
        buckets.overdue.push(task);
      } else if (due === today) {
        buckets.today.push(task);
      } else if (due <= endOfWeek) {
        buckets.thisWeek.push(task);
      }
      // 期日が来週以降：どの箱にも入れない
    } else {
      // 他人に振った依頼：確認する日で判定する
      const confirmDate = confirmDateOf(task);
      if (confirmDate !== null && confirmDate <= today) {
        buckets.toConfirm.push(task);
      }
      // 確認する日が未来、または確認日も期日もない：どの箱にも入れない
    }
  }

  // 箱の中に入っているのは期日（または確認する日）があるタスクだけなので、"" は使われない
  buckets.overdue.sort(byDateThenId((t) => t.dueDate ?? ""));
  buckets.thisWeek.sort(byDateThenId((t) => t.dueDate ?? ""));
  buckets.today.sort((a, b) => a.id - b.id);
  buckets.noDueDate.sort((a, b) => a.id - b.id);
  buckets.toConfirm.sort(byDateThenId((t) => confirmDateOf(t) ?? ""));

  return buckets;
}
