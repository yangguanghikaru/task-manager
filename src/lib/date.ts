// 日付として受け付ける年の下限（ADR-015 の追記）
export const MIN_YEAR = 2000;

// 日付入力の min に使う下限。API の入力チェック（isValidDateString）と同じ下限
export const MIN_DATE = `${MIN_YEAR}-01-01`;

export function isValidDateString(s: string): boolean {
  // 1. 形式の確認
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return false;
  }

  // 1.5 年の下限の確認（形式の確認を通っているので、先頭4文字は数字）
  if (Number(s.slice(0, 4)) < MIN_YEAR) {
    return false;
  }

  // 2. 変換できる日付か確認
  const date = new Date(s + "T00:00:00Z");
  if (isNaN(date.getTime())) {
    return false;
  }

  // 3. 実在する日付か確認（2026-02-30 は、変換すると 2026-03-02 になり、一致しない）
  return date.toISOString().slice(0, 10) === s;
}

// 日本時間（UTC+9）と UTC の差（ミリ秒）
const TOKYO_OFFSET_MS = 9 * 60 * 60 * 1000;

/**
 * now を日本時間に直した日付を "YYYY-MM-DD" で返す。
 *
 * 計算方法：UTC の時刻に9時間を足し、UTC として日付を取り出す。
 * 日本には夏時間がなく、時差は常に +9 時間なので、この足し算で正しく求められる。
 * getDate() などの、実行環境のタイムゾーンに依存するメソッドを使わないため、
 * どの PC・サーバーで実行しても同じ結果になる。
 */
export function getTodayInTokyo(now: Date): string {
  return new Date(now.getTime() + TOKYO_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * バックアップのフォルダ名（日本時間の "YYYYMMDD-HHmm"。例：20261208-1700）を返す（ADR-012）。
 * 計算方法は getTodayInTokyo と同じ（UTC の時刻に9時間を足し、UTC として取り出す）
 */
export function formatBackupFolderName(now: Date): string {
  // "YYYY-MM-DDTHH:mm:ss.sssZ" の先頭16文字（"YYYY-MM-DDTHH:mm"）から、数字だけを並べ直す
  const iso = new Date(now.getTime() + TOKYO_OFFSET_MS).toISOString();
  return `${iso.slice(0, 10).replaceAll("-", "")}-${iso.slice(11, 13)}${iso.slice(14, 16)}`;
}

/**
 * today を含む週（月曜〜日曜）の、日曜日を "YYYY-MM-DD" で返す。
 * today が日曜日のときは、today 自身を返す。
 *
 * 前提：today は正しい日付の文字列（isValidDateString が true になるもの）。
 * この関数では入力チェックをしない。
 *
 * 日付を UTC の0時として扱い、getUTCDay() と setUTCDate() だけで計算するので、
 * 実行環境のタイムゾーンに依存しない。
 */
export function getEndOfWeek(today: string): string {
  const date = new Date(today + "T00:00:00Z");
  const dayOfWeek = date.getUTCDay(); // 0 = 日曜、1 = 月曜、…、6 = 土曜
  const daysUntilSunday = (7 - dayOfWeek) % 7; // 日曜なら 0
  date.setUTCDate(date.getUTCDate() + daysUntilSunday);
  return date.toISOString().slice(0, 10);
}

/**
 * date に days 日を足した日付を "YYYY-MM-DD" で返す（days が負なら引く）。
 *
 * 前提：date は正しい日付の文字列（isValidDateString が true になるもの）。
 * この関数では入力チェックをしない。
 *
 * getEndOfWeek と同じく、日付を UTC の0時として扱い、setUTCDate() だけで計算するので、
 * 実行環境のタイムゾーンに依存しない。月末・年末・うるう年の繰り上がりは、Date が自動で行う。
 */
export function addDays(date: string, days: number): string {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * date の曜日を数で返す（0 = 日曜、1 = 月曜、…、6 = 土曜）。
 *
 * 前提：date は正しい日付の文字列（isValidDateString が true になるもの）。
 * この関数では入力チェックをしない。
 *
 * getEndOfWeek と同じく、日付を UTC の0時として扱い getUTCDay() で求めるので、
 * 実行環境のタイムゾーンに依存しない。
 */
export function getDayOfWeek(date: string): number {
  return new Date(date + "T00:00:00Z").getUTCDay();
}

const WEEKDAYS_JA = "日月火水木金土";

/**
 * 画面に表示するための日付の文字列を返す。
 * - date の年が today の年と同じなら "M/D（曜）"（例：12/1（火））
 * - 違えば "YYYY/M/D（曜）"（例：2027/1/5（火））
 * - 月と日はゼロ埋めしない。括弧は全角
 *
 * 前提：today は getTodayInTokyo の値（"YYYY-MM-DD"）。today の形式はチェックしない。
 * date が正しい日付でない（isValidDateString が false の）ときは、例外を投げずに date をそのまま返す。
 *
 * 曜日は、日付を UTC の0時として扱い getUTCDay() で求めるので、実行環境のタイムゾーンに依存しない。
 */
export function formatDateJa(date: string, today: string): string {
  if (!isValidDateString(date)) return date;

  const [year, month, day] = date.split("-");
  const weekday = WEEKDAYS_JA[new Date(date + "T00:00:00Z").getUTCDay()];
  const monthDay = `${Number(month)}/${Number(day)}（${weekday}）`;

  return year === today.slice(0, 4) ? monthDay : `${year}/${monthDay}`;
}

/**
 * 今日の画面の見出しに使う、月日と曜日を返す（例：{ monthDay: "1月2日", weekday: "土曜日" }）。
 * 月と日はゼロ埋めしない。大きさと色を変えて出すので、1つの文字列にせず分けて返す。
 *
 * 前提と曜日の求め方は getDayOfWeek と同じ（入力チェックをしない）。
 */
export function formatMonthDayJa(date: string): {
  monthDay: string;
  weekday: string;
} {
  const [, month, day] = date.split("-");
  return {
    monthDay: `${Number(month)}月${Number(day)}日`,
    weekday: `${WEEKDAYS_JA[getDayOfWeek(date)]}曜日`,
  };
}

/**
 * 画面に表示するための日時の文字列を返す（例：12/5（土）20:25）。
 * - dateTime は API が返す ISO 形式の文字列（例："2026-12-05T11:25:20.468Z"）
 * - 日本時間に直し、日付の部分は formatDateJa と同じ形、続けて時刻を "HH:mm"（間に空白なし）
 *
 * 前提：today は getTodayInTokyo の値（"YYYY-MM-DD"）。today の形式はチェックしない。
 * dateTime が日時として読めないときは、例外を投げずに dateTime をそのまま返す。
 *
 * getTodayInTokyo と同じく、9時間を足して UTC として読むので、実行環境のタイムゾーンに依存しない。
 */
export function formatDateTimeJa(dateTime: string, today: string): string {
  const time = new Date(dateTime).getTime();
  if (isNaN(time)) return dateTime;

  // 例："2026-12-05T20:25:20.468Z"（日本時間の日時を、UTC の形で表したもの）
  const tokyo = new Date(time + TOKYO_OFFSET_MS).toISOString();
  return formatDateJa(tokyo.slice(0, 10), today) + tokyo.slice(11, 16);
}
