import { describe, expect, it } from "vitest";
import { googleCallbackMessage, googleStatusKind } from "./google-tab";

describe("googleStatusKind", () => {
  it.each([
    {
      no: "K1",
      note: "連携中",
      input: { connected: true, invalidAt: null },
      expected: "connected",
    },
    {
      no: "K2",
      note: "切れた",
      input: { connected: false, invalidAt: "2026-12-26T02:10:00.000Z" },
      expected: "expired",
    },
    {
      no: "K3",
      note: "連携していない",
      input: { connected: false, invalidAt: null },
      expected: "not_connected",
    },
  ])("$no: $note", ({ input, expected }) => {
    expect(googleStatusKind(input)).toBe(expected);
  });
});

describe("googleCallbackMessage", () => {
  it("C1: 連携した", () => {
    expect(googleCallbackMessage("connected")).toEqual({
      tone: "success",
      text: "Google カレンダーと連携しました",
    });
  });

  it("C2: キャンセル", () => {
    expect(googleCallbackMessage("denied")?.tone).toBe("info");
  });

  it("C3: 失敗", () => {
    expect(googleCallbackMessage("error")?.tone).toBe("error");
  });

  it("C4: ない・知らない値", () => {
    expect(googleCallbackMessage(null)).toBeNull();
    expect(googleCallbackMessage("abc")).toBeNull();
  });
});
