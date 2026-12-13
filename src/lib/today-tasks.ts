import { previousBusinessDayIfHoliday } from "@/lib/business-day";
import { addDays, formatDateJa, getEndOfWeek } from "@/lib/date";

// 確認日が空のとき、期日の何日前を「確認する日」にするか（ADR-016）。使いながら調整する
export const FOLLOW_UP_LEAD_DAYS = 7;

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
  // 期日が休みのとき、前の営業日へ前倒しするか。業務のプロジェクトのタスクは true、個人は false（ADR-027）
  shiftOnHoliday: boolean;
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

// 「確認する日」と、それが入力した確認日か、自動で計算した日か
export type ConfirmDate = {
  source: "followUp" | "auto"; // followUp：入力した確認日／auto：期日から計算した日
  date: string; // "YYYY-MM-DD"
};

/**
 * 依頼の確認で使う「確認する日」を返す（ADR-016）。
 * - 確認日が入力されていれば、確認日（期日は見ない。期日より後でも、入力した値を使う）
 * - 確認日が空で期日があれば、期日の FOLLOW_UP_LEAD_DAYS 日前（表示のたびに計算し、保存しない）
 * - どちらもなければ null
 * 振り分け・並べ替え（classifyTodayTasks）と、画面のラベル表示の両方で使い、
 * 「確認する日」の考え方を1か所にまとめる。
 */
export function getConfirmDate(
  task: Pick<TodayTaskInput, "dueDate" | "followUpDate">,
): ConfirmDate | null {
  if (task.followUpDate !== null) {
    return { source: "followUp", date: task.followUpDate };
  }
  if (task.dueDate !== null) {
    return {
      source: "auto",
      date: addDays(task.dueDate, -FOLLOW_UP_LEAD_DAYS),
    };
  }
  return null;
}

// 他人に振ったタスクの確認日。空なら期日から計算した日を出す（ADR-016）。S3 のタスク詳細でも使う
export function formatConfirmDate(
  task: Pick<TodayTaskInput, "dueDate" | "followUpDate">,
  today: string,
): string {
  const confirm = getConfirmDate(task);
  if (confirm === null) return "—";
  if (confirm.source === "followUp") return formatDateJa(confirm.date, today);
  return `${formatDateJa(confirm.date, today)}（期日の${FOLLOW_UP_LEAD_DAYS}日前）`;
}

function confirmDateOf(task: TodayTaskInput): string | null {
  return getConfirmDate(task)?.date ?? null;
}

/**
 * S1（今日の画面）の箱に、タスクを振り分ける。
 *
 * - 受け取ったオブジェクトを、コピーせずにそのまま箱に入れる
 * - 完了（FINISHED）のタスクは、どの箱にも入れない
 * - 担当者が自分のタスクは「実際の期日」で、自分以外のタスクは確認する日で振り分ける
 *   - 実際の期日：期日が休み（土日・holidays の日）なら、その前の営業日。休みでなければ期日のまま。
 *     shiftOnHoliday が false のタスク（個人のプロジェクト。ADR-027）は、いつも期日のまま
 *   - 元の期日 < 今日 → 期限切れ
 *   - 実際の期日 ≦ 今日 ≦ 元の期日 → 今日（休みの日に開いたときも、期限切れにしない）
 *   - 今日 < 実際の期日 ≦ 今週の日曜 → 今週
 *   - 箱の中の並び（期限切れ・今週）は、元の期日で並べる
 * - 日付は "YYYY-MM-DD" の文字列どうしで比べる（Date に変換しない）
 *
 * today は正しい日付の文字列（getTodayInTokyo の結果など）である前提。
 * holidays を渡さなければ、土日だけを休みとして扱う。
 */
export function classifyTodayTasks<T extends TodayTaskInput>(
  tasks: T[],
  meId: number,
  today: string,
  holidays: ReadonlySet<string> = new Set(),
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
      // 自分の作業：実際の期日（休みなら前の営業日）で振り分ける
      if (task.dueDate === null) {
        buckets.noDueDate.push(task);
        continue;
      }
      const due = task.dueDate;
      // 個人のプロジェクトのタスクは前倒ししない（実際の期日 = 元の期日）
      const actualDue = task.shiftOnHoliday
        ? previousBusinessDayIfHoliday(due, holidays)
        : due;
      if (due < today) {
        // 元の期日を過ぎた
        buckets.overdue.push(task);
      } else if (actualDue <= today) {
        // 実際の期日 ≦ 今日 ≦ 元の期日（休みの日に開いたときも、期限切れにしない）
        buckets.today.push(task);
      } else if (actualDue <= endOfWeek) {
        buckets.thisWeek.push(task);
      }
      // 実際の期日が来週以降：どの箱にも入れない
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
