import { describe, expect, it } from "vitest";
import {
  calendarRange,
  groupCalendarItems,
  toCalendarItem,
  type CalendarItem,
} from "@/lib/google-calendar-read";

describe("calendarRange", () => {
  it("R1: 範囲", () => {
    expect(calendarRange("2026-12-19")).toEqual({
      timeMin: "2026-12-19T00:00:00+09:00",
      timeMax: "2026-12-27T00:00:00+09:00",
    });
  });

  it("R2: 年をまたぐ", () => {
    expect(calendarRange("2026-12-28")).toEqual({
      timeMin: "2026-12-28T00:00:00+09:00",
      timeMax: "2027-01-05T00:00:00+09:00",
    });
  });
});

// 時刻つきの予定（違う所だけ上書きする）
const timed = (overrides: Record<string, unknown> = {}) => ({
  id: "ev1",
  summary: "面接",
  start: { dateTime: "2026-12-21T10:00:00+09:00" },
  end: { dateTime: "2026-12-21T11:00:00+09:00" },
  htmlLink: "https://www.google.com/calendar/event?eid=abc",
  ...overrides,
});

describe("toCalendarItem", () => {
  it("I1: 時刻あり（+09:00）", () => {
    expect(toCalendarItem(timed())).toEqual({
      id: "ev1",
      title: "面接",
      allDay: false,
      date: "2026-12-21",
      startTime: "10:00",
      endTime: "11:00",
      link: "https://www.google.com/calendar/event?eid=abc",
    });
  });

  it("I2: UTC を東京に", () => {
    const item = toCalendarItem(
      timed({
        start: { dateTime: "2026-12-21T01:00:00Z" },
        end: { dateTime: "2026-12-21T02:00:00Z" },
      }),
    );
    expect(item?.date).toBe("2026-12-21");
    expect(item?.startTime).toBe("10:00");
    expect(item?.endTime).toBe("11:00");
  });

  it("I3: UTC で日付が変わる", () => {
    const item = toCalendarItem(
      timed({
        start: { dateTime: "2026-12-21T15:30:00Z" },
        end: { dateTime: "2026-12-21T16:00:00Z" },
      }),
    );
    expect(item?.date).toBe("2026-12-22");
    expect(item?.startTime).toBe("00:30");
    expect(item?.endTime).toBe("01:00");
  });

  it("I4: 終日", () => {
    const item = toCalendarItem(
      timed({ start: { date: "2026-12-23" }, end: { date: "2026-12-24" } }),
    );
    expect(item?.allDay).toBe(true);
    expect(item?.date).toBe("2026-12-23");
    expect(item?.startTime).toBeNull();
    expect(item?.endTime).toBeNull();
  });

  it("I5: 誕生日は除く", () => {
    expect(toCalendarItem(timed({ eventType: "birthday" }))).toBeNull();
  });

  it("I6: 取り消しは除く", () => {
    expect(toCalendarItem(timed({ status: "cancelled" }))).toBeNull();
  });

  it("I7: 題名なし", () => {
    expect(toCalendarItem(timed({ summary: undefined }))?.title).toBe(
      "（タイトルなし）",
    );
    expect(toCalendarItem(timed({ summary: "" }))?.title).toBe(
      "（タイトルなし）",
    );
  });

  it("I8: 危ないリンク", () => {
    expect(
      toCalendarItem(timed({ htmlLink: "javascript:alert(1)" }))?.link,
    ).toBeNull();
    expect(toCalendarItem(timed())?.link).toBe(
      "https://www.google.com/calendar/event?eid=abc",
    );
  });

  it("I9: 日をまたぐ予定", () => {
    const item = toCalendarItem(
      timed({
        start: { dateTime: "2026-12-21T23:00:00+09:00" },
        end: { dateTime: "2026-12-22T01:00:00+09:00" },
      }),
    );
    expect(item?.startTime).toBe("23:00");
    expect(item?.endTime).toBeNull();
  });

  it("I10: id がない", () => {
    expect(toCalendarItem(timed({ id: undefined }))).toBeNull();
  });

  it("I11: start に date も dateTime もない", () => {
    expect(toCalendarItem(timed({ start: {} }))).toBeNull();
  });
});

describe("groupCalendarItems", () => {
  const item = (
    id: string,
    date: string,
    startTime: string | null,
  ): CalendarItem => ({
    id,
    title: id,
    allDay: startTime === null,
    date,
    startTime,
    endTime: null,
    link: null,
  });

  it("G1: 組み分けと順番", () => {
    const A = item("A", "2026-12-18", null);
    const B = item("B", "2026-12-19", "15:00");
    const C = item("C", "2026-12-21", "09:00");
    const D = item("D", "2026-12-21", null);
    expect(groupCalendarItems([C, B, D, A], "2026-12-19")).toEqual([
      { date: "2026-12-19", items: [A, B] },
      { date: "2026-12-21", items: [D, C] },
    ]);
  });

  it("G4: 前の日の時刻つきの予定は今日の組に入り、終日の後ろに並ぶ", () => {
    const E = item("E", "2026-12-18", "23:00");
    const F = item("F", "2026-12-19", null);
    expect(groupCalendarItems([E, F], "2026-12-19")).toEqual([
      { date: "2026-12-19", items: [F, E] },
    ]);
  });

  it("G2: 空", () => {
    expect(groupCalendarItems([], "2026-12-19")).toEqual([]);
  });
});
