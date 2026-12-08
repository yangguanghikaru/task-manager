import { describe, expect, it } from "vitest";
import { buildProgressReport, extractUrls } from "@/lib/progress-report";

describe("extractUrls", () => {
  it.each([
    {
      note: "E1 文の中の URL",
      bodies: ["見て https://a.example/x"],
      expected: ["https://a.example/x"],
    },
    {
      note: "E2 Markdown のリンク",
      bodies: ["[フロー](https://a.example/f)"],
      expected: ["https://a.example/f"],
    },
    {
      note: "E3 URL のすぐ後に日本語",
      bodies: ["https://a.example/xを確認"],
      expected: ["https://a.example/x"],
    },
    {
      note: "E4 最後の句読点",
      bodies: ["https://a.example/x. と https://a.example/y,"],
      expected: ["https://a.example/x", "https://a.example/y"],
    },
    {
      note: "E5 本文をまたぐ重複",
      bodies: ["https://a.example/x", "再掲 https://a.example/x"],
      expected: ["https://a.example/x"],
    },
    {
      note: "E6 1つの本文に複数（順番）",
      bodies: ["https://a.example/2 https://a.example/1"],
      expected: ["https://a.example/2", "https://a.example/1"],
    },
    {
      note: "E7 大文字のスキーム",
      bodies: ["HTTPS://A.example/x"],
      expected: ["HTTPS://A.example/x"],
    },
    {
      note: "E8 http(s) 以外は拾わない",
      bodies: ["javascript:alert(1) ftp://a.example/x"],
      expected: [],
    },
    {
      note: "E10 山かっこ",
      bodies: ["<https://a.example/x>"],
      expected: ["https://a.example/x"],
    },
    {
      note: "E11 クエリと # を残す",
      bodies: ["https://a.example/x?id=1&b=2#c"],
      expected: ["https://a.example/x?id=1&b=2#c"],
    },
  ])("$note", ({ bodies, expected }) => {
    expect(extractUrls(bodies)).toEqual(expected);
  });

  it("E9 URL なし・空の配列", () => {
    expect(extractUrls(["なし"])).toEqual([]);
    expect(extractUrls([])).toEqual([]);
  });
});

describe("buildProgressReport", () => {
  it.each([
    {
      note: "P1 1件、URL なし",
      items: [{ title: "ログイン修正", status: "FINISHED" as const, urls: [] }],
      expected:
        "お疲れ様です。進捗報告です。\n\n1. ログイン修正（完了）\n\nご確認よろしくお願いいたします。",
    },
    {
      note: "P2 2件、状態と URL",
      items: [
        {
          title: "A",
          status: "FINISHED" as const,
          urls: ["https://a.example/1"],
        },
        { title: "B", status: "IN_PROGRESS" as const, urls: [] },
      ],
      expected:
        "お疲れ様です。進捗報告です。\n\n1. A（完了）\n   https://a.example/1\n2. B（進行中）\n\nご確認よろしくお願いいたします。",
    },
    {
      note: "P3 1件に URL が2つ",
      items: [
        {
          title: "A",
          status: "PENDING_CONFIRMATION" as const,
          urls: ["https://a.example/1", "https://a.example/2"],
        },
      ],
      expected:
        "お疲れ様です。進捗報告です。\n\n1. A（確認待ち）\n   https://a.example/1\n   https://a.example/2\n\nご確認よろしくお願いいたします。",
    },
    { note: "P4 空", items: [], expected: "" },
  ])("$note", ({ items, expected }) => {
    expect(buildProgressReport(items)).toBe(expected);
  });
});
