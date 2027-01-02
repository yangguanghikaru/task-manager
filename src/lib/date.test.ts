import { describe, expect, it } from "vitest";
import {
  addDays,
  formatBackupFolderName,
  formatDateJa,
  formatDateTimeJa,
  formatMonthDayJa,
  getDayOfWeek,
  getEndOfWeek,
  getTodayInTokyo,
  isValidDateString,
  MIN_DATE,
} from "@/lib/date";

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

describe("MIN_DATE", () => {
  it("D1: MIN_DATE は API の入力チェックを通る", () => {
    expect(isValidDateString(MIN_DATE)).toBe(true);
  });
});

describe("getTodayInTokyo", () => {
  it.each([
    {
      now: "2026-11-29T14:59:59Z",
      expected: "2026-11-29",
      note: "日本時間 23:59:59",
    },
    {
      now: "2026-11-29T15:00:00Z",
      expected: "2026-11-30",
      note: "日本時間 0:00 で日付が変わる",
    },
    { now: "2026-11-30T15:00:00Z", expected: "2026-12-01", note: "月をまたぐ" },
    { now: "2026-12-31T15:00:00Z", expected: "2027-01-01", note: "年をまたぐ" },
    {
      now: "2028-02-28T15:00:00Z",
      expected: "2028-02-29",
      note: "うるう年の2月29日",
    },
  ])("$note（$now）→ $expected", ({ now, expected }) => {
    expect(getTodayInTokyo(new Date(now))).toBe(expected);
  });
});

describe("getEndOfWeek", () => {
  it.each([
    { today: "2026-11-30", expected: "2026-12-06", note: "月曜" },
    { today: "2026-12-05", expected: "2026-12-06", note: "土曜" },
    { today: "2026-12-06", expected: "2026-12-06", note: "日曜は自分自身" },
    { today: "2026-12-31", expected: "2027-01-03", note: "木曜・年をまたぐ" },
    {
      today: "2028-02-28",
      expected: "2028-03-05",
      note: "月曜・うるう年の2月をまたぐ",
    },
  ])("$note（$today）→ $expected", ({ today, expected }) => {
    expect(getEndOfWeek(today)).toBe(expected);
  });
});

describe("addDays", () => {
  it.each([
    {
      date: "2026-12-08",
      days: -7,
      expected: "2026-12-01",
      note: "同じ月の中",
    },
    {
      date: "2026-12-03",
      days: -7,
      expected: "2026-11-26",
      note: "月をまたぐ",
    },
    {
      date: "2027-01-05",
      days: -7,
      expected: "2026-12-29",
      note: "年をまたぐ",
    },
    {
      date: "2028-03-05",
      days: -7,
      expected: "2028-02-27",
      note: "うるう年の2月をまたぐ",
    },
    {
      date: "2027-03-05",
      days: -7,
      expected: "2027-02-26",
      note: "うるう年でない2月をまたぐ",
    },
    { date: "2026-11-29", days: 0, expected: "2026-11-29", note: "0日" },
  ])("$note（$date, $days）→ $expected", ({ date, days, expected }) => {
    expect(addDays(date, days)).toBe(expected);
  });
});

describe("getDayOfWeek", () => {
  it.each([
    { no: "W1", date: "2026-12-20", expected: 0, note: "日曜は 0" },
    { no: "W2", date: "2026-12-14", expected: 1, note: "月曜は 1" },
    { no: "W3", date: "2026-12-16", expected: 3, note: "平日の途中（水）" },
    { no: "W4", date: "2026-12-19", expected: 6, note: "土曜は 6" },
    { no: "W5", date: "2028-02-29", expected: 2, note: "うるう日（火）" },
  ])("$no: $note（$date）→ $expected", ({ date, expected }) => {
    expect(getDayOfWeek(date)).toBe(expected);
  });
});

describe("formatDateJa", () => {
  it.each([
    {
      no: 1,
      note: "今年（基本）",
      date: "2026-12-01",
      today: "2026-12-01",
      expected: "12/1（火）",
    },
    {
      no: 2,
      note: "月と日をゼロ埋めしない",
      date: "2026-01-05",
      today: "2026-12-01",
      expected: "1/5（月）",
    },
    {
      no: 3,
      note: "来年は年を出す",
      date: "2027-01-05",
      today: "2026-12-01",
      expected: "2027/1/5（火）",
    },
    {
      no: 4,
      note: "去年も年を出す",
      date: "2025-12-31",
      today: "2026-01-01",
      expected: "2025/12/31（水）",
    },
    {
      no: 5,
      note: "曜日の端（日曜）",
      date: "2026-12-06",
      today: "2026-12-01",
      expected: "12/6（日）",
    },
    {
      no: 6,
      note: "曜日の端（土曜）",
      date: "2026-12-05",
      today: "2026-12-01",
      expected: "12/5（土）",
    },
    {
      no: 7,
      note: "うるう日",
      date: "2028-02-29",
      today: "2028-01-01",
      expected: "2/29（火）",
    },
    {
      no: 8,
      note: "存在しない日はそのまま返す",
      date: "2026-02-30",
      today: "2026-12-01",
      expected: "2026-02-30",
    },
    {
      no: 9,
      note: "空文字はそのまま返す",
      date: "",
      today: "2026-12-01",
      expected: "",
    },
  ])("#$no $note（$date）→ $expected", ({ date, today, expected }) => {
    expect(formatDateJa(date, today)).toBe(expected);
  });
});

describe("formatMonthDayJa", () => {
  it.each([
    {
      no: 1,
      note: "月と日をゼロ埋めしない",
      date: "2027-01-02",
      expected: { monthDay: "1月2日", weekday: "土曜日" },
    },
    {
      no: 2,
      note: "2けたの月と日",
      date: "2026-12-25",
      expected: { monthDay: "12月25日", weekday: "金曜日" },
    },
    {
      no: 3,
      note: "日曜日（曜日の並びの先頭）",
      date: "2027-01-03",
      expected: { monthDay: "1月3日", weekday: "日曜日" },
    },
    {
      no: 4,
      note: "うるう日",
      date: "2028-02-29",
      expected: { monthDay: "2月29日", weekday: "火曜日" },
    },
  ])("#$no $note（$date）", ({ date, expected }) => {
    expect(formatMonthDayJa(date)).toEqual(expected);
  });
});

describe("formatDateTimeJa", () => {
  it.each([
    {
      no: 1,
      note: "同じ年",
      dateTime: "2026-12-05T11:25:20.468Z",
      today: "2026-12-05",
      expected: "12/5（土）20:25",
    },
    {
      no: 2,
      note: "UTC の15時で日本の翌日になる",
      dateTime: "2026-12-04T15:30:00.000Z",
      today: "2026-12-05",
      expected: "12/5（土）00:30",
    },
    {
      no: 3,
      note: "UTC の15時より前は前日のまま",
      dateTime: "2026-12-04T14:59:00.000Z",
      today: "2026-12-05",
      expected: "12/4（金）23:59",
    },
    {
      no: 4,
      note: "日本時間で年が変わる",
      dateTime: "2025-12-31T15:00:00.000Z",
      today: "2026-01-05",
      expected: "1/1（木）00:00",
    },
    {
      no: 5,
      note: "年が違う",
      dateTime: "2025-12-05T03:04:00.000Z",
      today: "2026-12-05",
      expected: "2025/12/5（金）12:04",
    },
    {
      no: 6,
      note: "日時として読めない",
      dateTime: "abc",
      today: "2026-12-05",
      expected: "abc",
    },
  ])("#$no $note（$dateTime）→ $expected", ({ dateTime, today, expected }) => {
    expect(formatDateTimeJa(dateTime, today)).toBe(expected);
  });
});

describe("formatBackupFolderName", () => {
  it.each([
    {
      note: "B1 同じ日",
      now: "2026-12-08T08:00:00Z",
      expected: "20261208-1700",
    },
    {
      note: "B2 日本時間では翌日",
      now: "2026-12-08T15:30:00Z",
      expected: "20261209-0030",
    },
    {
      note: "B3 日本時間では年明け",
      now: "2026-12-31T15:05:00Z",
      expected: "20270101-0005",
    },
  ])("$note（$now）→ $expected", ({ now, expected }) => {
    expect(formatBackupFolderName(new Date(now))).toBe(expected);
  });
});
