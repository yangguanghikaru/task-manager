import { describe, expect, it } from "vitest";
import {
  isNonBusinessDay,
  parseHolidayCsv,
  previousBusinessDayIfHoliday,
} from "@/lib/business-day";

// 祝日の集合（2027 年の一部。内閣府の CSV と同じ日）
const H: ReadonlySet<string> = new Set([
  "2027-01-01",
  "2027-01-11",
  "2027-04-29",
  "2027-05-03",
  "2027-05-04",
  "2027-05-05",
]);

describe("isNonBusinessDay", () => {
  it.each([
    { no: "N1", note: "平日", date: "2026-12-16", expected: false }, // 水
    { no: "N2", note: "土曜", date: "2026-12-19", expected: true },
    { no: "N3", note: "日曜", date: "2026-12-20", expected: true },
    { no: "N4", note: "祝日", date: "2027-01-11", expected: true }, // 月・祝
  ])("$no: $note（$date）→ $expected", ({ date, expected }) => {
    expect(isNonBusinessDay(date, H)).toBe(expected);
  });
});

describe("previousBusinessDayIfHoliday", () => {
  it.each([
    {
      no: "B1",
      note: "平日はそのまま",
      date: "2026-12-16", // 水
      holidays: H,
      expected: "2026-12-16",
    },
    {
      no: "B2",
      note: "土曜は金曜へ",
      date: "2026-12-19",
      holidays: H,
      expected: "2026-12-18",
    },
    {
      no: "B3",
      note: "日曜は金曜へ",
      date: "2026-12-20",
      holidays: H,
      expected: "2026-12-18",
    },
    {
      no: "B4",
      note: "祝日の月曜は前の金曜へ",
      date: "2027-01-11",
      holidays: H,
      expected: "2027-01-08",
    },
    {
      no: "B5",
      note: "祝日と土日が続くと、まとめて戻る",
      date: "2027-01-02", // 土。前の日 1/1 は祝日
      holidays: H,
      expected: "2026-12-31",
    },
    {
      no: "B6",
      note: "連休の最後の日",
      date: "2027-05-05", // 水・祝。5/1〜5/5 が休み
      holidays: H,
      expected: "2027-04-30",
    },
    {
      no: "B7",
      note: "祝日のデータが空なら土日だけを見る",
      date: "2027-01-11",
      holidays: new Set<string>(),
      expected: "2027-01-11",
    },
  ])("$no: $note（$date）→ $expected", ({ date, holidays, expected }) => {
    expect(previousBusinessDayIfHoliday(date, holidays)).toBe(expected);
  });
});

describe("parseHolidayCsv", () => {
  it("C1: 見出しを飛ばし、日付を0埋めにそろえる", () => {
    expect(
      parseHolidayCsv(
        "見出しA,見出しB\r\n2027/1/1,元日\r\n2027/1/11,成人の日\r\n",
      ),
    ).toEqual([
      { date: "2027-01-01", name: "元日" },
      { date: "2027-01-11", name: "成人の日" },
    ]);
  });

  it("C2: LF だけでもよい", () => {
    expect(parseHolidayCsv("見出しA,見出しB\n2027/5/3,憲法記念日")).toEqual([
      { date: "2027-05-03", name: "憲法記念日" },
    ]);
  });

  it("C3: 見出しだけなら空", () => {
    expect(parseHolidayCsv("見出しA,見出しB\r\n")).toEqual([]);
  });

  it("C4: ありえない日付は例外", () => {
    expect(() =>
      parseHolidayCsv("見出しA,見出しB\r\n2027/2/30,テスト"),
    ).toThrow();
  });

  it("C5: 列が足りない行は例外", () => {
    expect(() => parseHolidayCsv("見出しA,見出しB\r\n2027/1/1")).toThrow();
  });

  it("C6: 2000 年より前の行も読める（年の下限を見ない）", () => {
    expect(parseHolidayCsv("見出しA,見出しB\r\n1955/1/1,元日\r\n")).toEqual([
      { date: "1955-01-01", name: "元日" },
    ]);
  });

  it("C7: 形は合っていても、ありえない月は例外", () => {
    expect(() =>
      parseHolidayCsv("見出しA,見出しB\r\n2027/13/1,テスト"),
    ).toThrow();
  });
});
