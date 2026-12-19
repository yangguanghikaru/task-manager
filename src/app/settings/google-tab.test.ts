import { describe, expect, it } from "vitest";
import {
  estimateGoogleExpiry,
  googleCallbackMessage,
  googleStatusKind,
} from "./google-tab";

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

describe("estimateGoogleExpiry", () => {
  it("D1: 7日後", () => {
    expect(estimateGoogleExpiry("2026-12-19T02:09:17.921Z")).toBe(
      "2026-12-26T02:09:17.921Z",
    );
  });

  it("D2: 月をまたぐ", () => {
    expect(estimateGoogleExpiry("2026-12-28T15:00:00.000Z")).toBe(
      "2027-01-04T15:00:00.000Z",
    );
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
