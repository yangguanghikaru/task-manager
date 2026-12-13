import { parseHolidayCsv, type HolidayRow } from "@/lib/business-day";

/**
 * 祝日の CSV の本文から、DB に入れる行を作る（ADR-025）。
 * - parseHolidayCsv で読み、date >= minDate の行だけを返す（minDate には MIN_DATE を渡す）
 * - 残った行が0件なら例外（空の CSV で、DB の祝日を全部消さないため）
 * - 同じ日付が2回出たら例外（date は主キーなので、入れるときに失敗するため、先に止める）
 * - 並びは CSV のまま
 */
export function buildHolidayRows(
  csvText: string,
  minDate: string,
): HolidayRow[] {
  // "YYYY-MM-DD" は、文字列の大小がそのまま日付の前後になる（ADR-015）
  const rows = parseHolidayCsv(csvText).filter((row) => row.date >= minDate);
  if (rows.length === 0) {
    throw new Error(`${minDate} 以降の祝日が CSV に1件もありません`);
  }

  const seen = new Set<string>();
  for (const row of rows) {
    if (seen.has(row.date)) {
      throw new Error(`祝日の CSV に同じ日付が2回あります：${row.date}`);
    }
    seen.add(row.date);
  }
  return rows;
}
