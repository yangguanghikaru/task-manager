import { describe, expect, it } from "vitest";
import { buildHolidayRows, isHolidayImportStale } from "@/lib/holiday-import";

const HEADER = "見出しA,見出しB";
const MIN = "2000-01-01";

// 見出しと行を CRLF でつなぎ、本物の CSV と同じく最後にも改行をつける
function csv(...rows: string[]): string {
  return [HEADER, ...rows].join("\r\n") + "\r\n";
}

describe("buildHolidayRows", () => {
  it("I1: 2000年より前は外す", () => {
    expect(
      buildHolidayRows(csv("1999/12/23,天皇誕生日", "2000/1/1,元日"), MIN),
    ).toEqual([{ date: "2000-01-01", name: "元日" }]);
  });

  it("I2: 下限の日はふくむ", () => {
    expect(buildHolidayRows(csv("2000/1/1,元日"), MIN)).toEqual([
      { date: "2000-01-01", name: "元日" },
    ]);
  });

  it("I3: 残りが0件なら例外", () => {
    expect(() => buildHolidayRows(csv("1999/12/23,天皇誕生日"), MIN)).toThrow();
  });

  it("I4: 見出しだけでも例外", () => {
    expect(() => buildHolidayRows(csv(), MIN)).toThrow();
  });

  it("I5: 同じ日付が2回なら例外", () => {
    expect(() =>
      buildHolidayRows(csv("2027/1/1,元日", "2027/1/1,元日"), MIN),
    ).toThrow();
  });
});

describe("isHolidayImportStale", () => {
  const NOW = new Date("2026-12-13T03:00:00Z");

  it.each([
    { no: "S1", note: "取り込みがない", lastImportedAt: null, expected: true },
    {
      no: "S2",
      note: "今日取り込んだ",
      lastImportedAt: "2026-12-13T02:00:00.000Z",
      expected: false,
    },
    {
      no: "S3",
      note: "40日ちょうどたった",
      lastImportedAt: "2026-11-03T03:00:00.000Z",
      expected: true,
    },
    {
      no: "S4",
      note: "40日にあと1分足りない",
      lastImportedAt: "2026-11-03T03:01:00.000Z",
      expected: false,
    },
  ])(
    "$no: $note（$lastImportedAt）→ $expected",
    ({ lastImportedAt, expected }) => {
      expect(isHolidayImportStale(lastImportedAt, NOW, 40)).toBe(expected);
    },
  );
});
