import { addDays } from "@/lib/date";

// S1 の「ミーティング」の箱に、今日から何日先までのミーティングを出すか
export const MEETING_LOOKAHEAD_DAYS = 7;

/**
 * 近い日のミーティングがあるプロジェクトを選ぶ（S1。F16）。次の全部を満たすものを返す。
 * - status が IN_PROGRESS
 * - nextMeetingDate がある
 * - today ≦ nextMeetingDate ≦ today の days 日後（過ぎた日は出さない）
 * 並びは日付の早い順、同じ日は id の小さい順。受け取ったオブジェクトをそのまま返す（ほかの項目も残る）。
 * 日付は "YYYY-MM-DD" の文字列どうしで比べる（文字列の大小が日付の前後になる。ADR-015）。
 *
 * 前提：today は正しい日付の文字列（getTodayInTokyo の結果など）。この関数では入力チェックをしない。
 */
export function selectUpcomingMeetings<
  T extends {
    id: number;
    status: "IN_PROGRESS" | "FINISHED";
    nextMeetingDate: string | null;
  },
>(projects: T[], today: string, days: number): T[] {
  const last = addDays(today, days);
  return projects
    .filter(
      (p) =>
        p.status === "IN_PROGRESS" &&
        p.nextMeetingDate !== null &&
        today <= p.nextMeetingDate &&
        p.nextMeetingDate <= last,
    )
    .sort((a, b) => {
      // filter で null を除いているが、型の上では null のままなので "" に置き換えて比べる
      const dateA = a.nextMeetingDate ?? "";
      const dateB = b.nextMeetingDate ?? "";
      if (dateA !== dateB) return dateA < dateB ? -1 : 1;
      return a.id - b.id;
    });
}
