// 日付として受け付ける年の下限（ADR-015 の追記）
export const MIN_YEAR = 2000;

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
