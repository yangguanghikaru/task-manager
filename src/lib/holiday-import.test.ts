import { describe, expect, it } from "vitest";
import { buildHolidayRows } from "@/lib/holiday-import";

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
