// メインのカレンダー（primary）の予定を、今日の画面（S1）に出すための関数（ADR-028）。
// Prisma も fetch も使わない。予定は DB に保存しない
import { addDays } from "@/lib/date";

// 今日の画面に出す予定の1件
export type CalendarItem = {
  id: string;
  title: string;
  allDay: boolean;
  date: string; // "YYYY-MM-DD"（日本時間）
  startTime: string | null; // "HH:MM"（日本時間）。終日なら null
  endTime: string | null; // "HH:MM"。終日・日をまたぐ予定なら null
  link: string | null; // Google カレンダーで開くリンク（https のものだけ）
};

/**
 * 読む範囲。今日の 0 時（日本時間）から、7日先の翌日の 0 時まで（今日〜7日先の予定）
 */
export function calendarRange(today: string): {
  timeMin: string;
  timeMax: string;
} {
  return {
    timeMin: `${today}T00:00:00+09:00`,
    timeMax: `${addDays(today, 8)}T00:00:00+09:00`,
  };
}

// 日本時間（UTC+9）と UTC の差（ミリ秒）。日本には夏時間がないので、いつも 9 時間
const TOKYO_OFFSET_MS = 9 * 60 * 60 * 1000;

// ISO の日時を、日本時間の日付と時刻にする。読めなければ null（getTodayInTokyo と同じ計算）
function toTokyo(dateTime: string): { date: string; time: string } | null {
  const ms = Date.parse(dateTime);
  if (isNaN(ms)) return null;
  const iso = new Date(ms + TOKYO_OFFSET_MS).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

// JSON を読んだ値から、オブジェクトの項目を取り出す
function field(value: unknown, key: string): unknown {
  if (typeof value !== "object" || value === null) return undefined;
  return (value as Record<string, unknown>)[key];
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/**
 * events.list の1件（JSON を読んだ値）を、画面に出す形にする。
 * id がない・取り消した予定・誕生日の予定・開始の日付が読めない予定は null（呼ぶ側で捨てる）
 */
export function toCalendarItem(item: unknown): CalendarItem | null {
  const id = stringOrNull(field(item, "id"));
  if (id === null) return null;
  if (field(item, "status") === "cancelled") return null;
  if (field(item, "eventType") === "birthday") return null;

  const summary = stringOrNull(field(item, "summary"));
  const title =
    summary === null || summary === "" ? "（タイトルなし）" : summary;
  const htmlLink = stringOrNull(field(item, "htmlLink"));
  // javascript: などを href に入れないため、https のリンクだけを使う
  const link =
    htmlLink !== null && htmlLink.startsWith("https://") ? htmlLink : null;

  const start = field(item, "start");
  const end = field(item, "end");

  // 終日の予定
  const startDate = stringOrNull(field(start, "date"));
  if (startDate !== null) {
    return {
      id,
      title,
      allDay: true,
      date: startDate,
      startTime: null,
      endTime: null,
      link,
    };
  }

  // 時刻つきの予定
  const startDateTime = stringOrNull(field(start, "dateTime"));
  const startTokyo = startDateTime === null ? null : toTokyo(startDateTime);
  if (startTokyo === null) return null;
  const endDateTime = stringOrNull(field(end, "dateTime"));
  const endTokyo = endDateTime === null ? null : toTokyo(endDateTime);
  return {
    id,
    title,
    allDay: false,
    date: startTokyo.date,
    startTime: startTokyo.time,
    // 終わりの時刻は、始まりと同じ日（日本時間）のときだけ出す
    endTime:
      endTokyo !== null && endTokyo.date === startTokyo.date
        ? endTokyo.time
        : null,
    link,
  };
}

/**
 * 予定を日付ごとの組にする。今日より前の日付の予定（前から続く終日の予定など）は、今日の組に入れる。
 * 組は日付の昇順。組の中は終日が先、そのあと開始の時刻の昇順
 */
export function groupCalendarItems(
  items: CalendarItem[],
  today: string,
): { date: string; items: CalendarItem[] }[] {
  const groups = new Map<string, CalendarItem[]>();
  for (const item of items) {
    const date = item.date < today ? today : item.date;
    const list = groups.get(date);
    if (list === undefined) {
      groups.set(date, [item]);
    } else {
      list.push(item);
    }
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([date, list]) => ({
      date,
      items: [...list].sort(compareInDay),
    }));
}

// 組の中の並び：終日が先、そのあと開始の時刻の昇順（同じなら元の並びのまま）
function compareInDay(a: CalendarItem, b: CalendarItem): number {
  if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
  const ta = a.startTime ?? "";
  const tb = b.startTime ?? "";
  return ta < tb ? -1 : ta > tb ? 1 : 0;
}
