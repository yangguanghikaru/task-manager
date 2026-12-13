import { addDays, getDayOfWeek } from "@/lib/date";

// 休みの日：土曜・日曜・祝日（内閣府「国民の祝日」の CSV に載っている日。振替休日を含む）

/**
 * date が休みの日（土曜・日曜、または holidays に入っている日）なら true を返す。
 * date は "YYYY-MM-DD"。入力チェックはしない。
 */
export function isNonBusinessDay(
  date: string,
  holidays: ReadonlySet<string>,
): boolean {
  const day = getDayOfWeek(date);
  return day === 0 || day === 6 || holidays.has(date);
}

/**
 * date が休みでなければ、そのまま返す。
 * 休みなら、休みでない日になるまで1日ずつ前に戻した日を返す。
 * 日付は文字列のまま addDays で計算するので、タイムゾーンで日付がずれない。
 */
export function previousBusinessDayIfHoliday(
  date: string,
  holidays: ReadonlySet<string>,
): string {
  let current = date;
  while (isNonBusinessDay(current, holidays)) {
    current = addDays(current, -1);
  }
  return current;
}

export type HolidayRow = { date: string; name: string };

/**
 * 内閣府の祝日 CSV の本文（Shift_JIS から文字列に直したもの）を読み、祝日の一覧を返す。
 * - 1行目（見出し）は読み飛ばす。並びは CSV のまま
 * - 日付 "2027/1/1" は "2027-01-01" にそろえる
 * - 改行は CRLF・LF の両方を受け付け、最後の空行は無視する
 * - 列が2つでない行や、日付として正しくない行が1つでもあれば、例外を投げる
 *
 * CSV は 1955 年から載っているので、アプリの入力チェック（isValidDateString）の
 * 年の下限（2000 年）は使わず、形と実在する日かだけを確かめる。
 */
export function parseHolidayCsv(text: string): HolidayRow[] {
  const lines = text.split(/\r?\n/);
  if (lines[lines.length - 1] === "") lines.pop();

  return lines.slice(1).map((line, index) => {
    const lineNo = index + 2; // 見出しが1行目
    const columns = line.split(",");
    if (columns.length !== 2) {
      throw new Error(`祝日の CSV の ${lineNo} 行目：列が2つではありません`);
    }
    const [rawDate, name] = columns;
    const date = toIsoDate(rawDate);
    if (date === null) {
      throw new Error(`祝日の CSV の ${lineNo} 行目：日付が正しくありません`);
    }
    return { date, name };
  });
}

// "2027/1/1" を "2027-01-01" に直す。形が違う日や、実在しない日なら null
function toIsoDate(raw: string): string | null {
  const match = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(raw);
  if (match === null) return null;

  const [, year, month, day] = match;
  const iso = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;

  // 実在する日か確認（2027-02-30 は、変換すると 2027-03-02 になり、一致しない）
  const d = new Date(iso + "T00:00:00Z");
  if (isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso) return null;
  return iso;
}
