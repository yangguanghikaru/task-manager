import { describe, expect, it } from "vitest";
import { isValidDateString } from "@/lib/date";

describe("isValidDateString", () => {
  it.each([
    { input: "2026-11-29", expected: true, note: "通常の日付" },
    { input: "2028-02-29", expected: true, note: "うるう年の2月29日" },
    { input: "2026-02-29", expected: false, note: "うるう年でない2月29日" },
    { input: "2026-02-30", expected: false, note: "存在しない日" },
    { input: "2026-13-01", expected: false, note: "変換できない月" },
    { input: "2026/11/29", expected: false, note: "区切りがスラッシュ" },
    { input: "2026-1-5", expected: false, note: "月日が1桁" },
    { input: "", expected: false, note: "空文字" },
    { input: "2026-11-29T00:00:00Z", expected: false, note: "時刻つき" },
    {
      input: "2100-02-29",
      expected: false,
      note: "100で割り切れて、400で割り切れない年（うるう年でない）",
    },
    {
      input: "2000-02-29",
      expected: true,
      note: "400で割り切れる年（うるう年）",
    },
    { input: "2026-11-31", expected: false, note: "30日までの月の31日" },
    { input: "2026-00-10", expected: false, note: "0月" },
    { input: "2026-11-00", expected: false, note: "0日" },
    { input: " 2026-11-29", expected: false, note: "先頭に空白" },
    { input: "2026-11-29 ", expected: false, note: "末尾に空白" },
    { input: "２０２６-11-29", expected: false, note: "全角数字" },
    { input: "0000-01-01", expected: false, note: "0年" },
    { input: "0099-12-31", expected: false, note: "99年" },
    { input: "1999-12-31", expected: false, note: "年の下限の1日前" },
    { input: "2000-01-01", expected: true, note: "年の下限ちょうど" },
  ])("$note（$input）→ $expected", ({ input, expected }) => {
    expect(isValidDateString(input)).toBe(expected);
  });
});
