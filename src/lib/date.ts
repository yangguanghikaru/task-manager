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
