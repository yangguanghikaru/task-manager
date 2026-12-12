import { describe, expect, it } from "vitest";
import {
  buildExcerpt,
  highlightParts,
  matchesAllTerms,
  parseSearchQuery,
  pickExcerptRecord,
  searchBoxValue,
  sortSearchTasks,
} from "@/lib/search";

describe("parseSearchQuery", () => {
  it.each([
    { note: "1 1語", q: "権限", expected: ["権限"] },
    {
      note: "2 前後と間の半角空白",
      q: "  権限  プロファイル ",
      expected: ["権限", "プロファイル"],
    },
    {
      note: "3 全角空白で区切る",
      q: "権限　プロファイル",
      expected: ["権限", "プロファイル"],
    },
    { note: "4 空", q: "", expected: [] },
    { note: "5 空白だけ", q: "   ", expected: [] },
    { note: "6 同じ語は1つ", q: "権限 権限", expected: ["権限"] },
  ])("$note", ({ q, expected }) => {
    expect(parseSearchQuery(q)).toEqual(expected);
  });
});

describe("highlightParts", () => {
  it.each([
    {
      note: "7 先頭が一致",
      text: "権限セットを付与",
      terms: ["権限"],
      expected: [
        { text: "権限", match: true },
        { text: "セットを付与", match: false },
      ],
    },
    {
      note: "8 英字の大文字・小文字は区別しない（元の文字のまま返す）",
      text: "Apex trigger",
      terms: ["apex"],
      expected: [
        { text: "Apex", match: true },
        { text: " trigger", match: false },
      ],
    },
    {
      note: "9 複数回の一致",
      text: "フローとフロー",
      terms: ["フロー"],
      expected: [
        { text: "フロー", match: true },
        { text: "と", match: false },
        { text: "フロー", match: true },
      ],
    },
    {
      note: "10 同じ位置なら長い語",
      text: "権限セット",
      terms: ["権限", "権限セット"],
      expected: [{ text: "権限セット", match: true }],
    },
    {
      note: "11 一致なし",
      text: "abc",
      terms: ["x"],
      expected: [{ text: "abc", match: false }],
    },
    {
      note: "12 語なし",
      text: "abc",
      terms: [],
      expected: [{ text: "abc", match: false }],
    },
    {
      note: "30 全角の英字はそろえない",
      text: "ＡＰＥＸ と Apex",
      terms: ["apex"],
      expected: [
        { text: "ＡＰＥＸ と ", match: false },
        { text: "Apex", match: true },
      ],
    },
  ])("$note", ({ text, terms, expected }) => {
    expect(highlightParts(text, terms)).toEqual(expected);
  });
});

describe("buildExcerpt", () => {
  it.each([
    {
      note: "13 短いので切らない",
      body: "権限を付与した",
      terms: ["付与"],
      expected: "権限を付与した",
    },
    {
      note: "14 前後 30 文字で切り、…をつける",
      body: "あ".repeat(40) + "権限" + "い".repeat(40),
      terms: ["権限"],
      expected: "…" + "あ".repeat(30) + "権限" + "い".repeat(30) + "…",
    },
    {
      note: "15 改行は半角空白1つ",
      body: "1行目\n権限",
      terms: ["権限"],
      expected: "1行目 権限",
    },
    { note: "16 一致なし", body: "abc", terms: ["x"], expected: null },
    {
      note: "31 続いた改行（空行）は半角空白1つ",
      body: "a\n\nb",
      terms: ["b"],
      expected: "a b",
    },
    {
      note: "17 最初に一致した位置（どの語でもよい）",
      body: "フローを直して権限も",
      terms: ["権限", "フロー"],
      expected: "フローを直して権限も",
    },
    {
      note: "32 見出しの # を外す",
      body: "## 原因\nフローの条件",
      terms: ["条件"],
      expected: "原因 フローの条件",
    },
    {
      note: "33 箇条書きの - を外す",
      body: "- 対象：5万件\n- 次：計測",
      terms: ["計測"],
      expected: "対象：5万件 次：計測",
    },
    {
      note: "34 番号付きの「1. 」を外す",
      body: "1. 手順A\n2. 手順B",
      terms: ["手順B"],
      expected: "手順A 手順B",
    },
    {
      note: "35 引用の > を外す",
      body: "> 引用の条件",
      terms: ["条件"],
      expected: "引用の条件",
    },
    {
      note: "36 行の途中の # は残す",
      body: "C# の条件",
      terms: ["条件"],
      expected: "C# の条件",
    },
    {
      note: "37 後ろに空白のない # は残す",
      body: "#タグ の条件",
      terms: ["条件"],
      expected: "#タグ の条件",
    },
    {
      note: "E1 前の切れ目が絵文字の間なら、絵文字を含めて「…」をつけない",
      body: "😀" + "a".repeat(29) + "KEY",
      terms: ["KEY"],
      expected: "😀" + "a".repeat(29) + "KEY",
    },
    {
      note: "E2 後ろの切れ目が絵文字の間なら、絵文字を含めて「…」をつけない",
      body: "KEY" + "a".repeat(29) + "😀",
      terms: ["KEY"],
      expected: "KEY" + "a".repeat(29) + "😀",
    },
  ])("$note", ({ body, terms, expected }) => {
    expect(buildExcerpt(body, terms)).toBe(expected);
  });
});

describe("sortSearchTasks", () => {
  it("18 記録の一番新しい作成日時、記録がなければ登録日時の新しい順", () => {
    const tasks = [
      {
        id: 1, // A
        createdAt: new Date("2026-12-01T00:00:00Z"),
        records: [{ id: 11, createdAt: new Date("2026-12-10T00:00:00Z") }],
      },
      {
        id: 2, // B
        createdAt: new Date("2026-12-11T00:00:00Z"),
        records: [],
      },
      {
        id: 3, // C
        createdAt: new Date("2026-12-01T00:00:00Z"),
        records: [{ id: 31, createdAt: new Date("2026-12-09T00:00:00Z") }],
      },
    ];
    expect(sortSearchTasks(tasks).map((t) => t.id)).toEqual([2, 1, 3]);
  });

  it("19 日時が同じなら id の大きい順", () => {
    const at = new Date("2026-12-10T00:00:00Z");
    const tasks = [
      { id: 3, createdAt: at, records: [] },
      { id: 5, createdAt: at, records: [] },
    ];
    expect(sortSearchTasks(tasks).map((t) => t.id)).toEqual([5, 3]);
  });
});

describe("pickExcerptRecord", () => {
  it("20 一致する記録のうち、一番新しいもの", () => {
    const records = [
      { id: 1, body: "権限 古い", createdAt: new Date("2026-12-01T00:00:00Z") },
      {
        id: 2,
        body: "権限 新しい",
        createdAt: new Date("2026-12-02T00:00:00Z"),
      },
    ];
    expect(pickExcerptRecord(records, ["権限"])?.body).toBe("権限 新しい");
  });

  it("21 どの記録も一致しなければ null", () => {
    const records = [
      { id: 1, body: "関係ない", createdAt: new Date("2026-12-01T00:00:00Z") },
    ];
    expect(pickExcerptRecord(records, ["権限"])).toBeNull();
  });
});

describe("matchesAllTerms", () => {
  it.each([
    {
      note: "22 % をそのまま含む",
      title: "100% done",
      bodies: [],
      terms: ["%"],
      expected: true,
    },
    {
      note: "23 % を含まない",
      title: "abc",
      bodies: ["xyz"],
      terms: ["%"],
      expected: false,
    },
    {
      note: "24 _ をそのまま含む",
      title: "a_b",
      bodies: [],
      terms: ["_"],
      expected: true,
    },
    {
      note: "25 _ を含まない",
      title: "ab",
      bodies: [],
      terms: ["_"],
      expected: false,
    },
    {
      note: "26 語ごとにタイトルでも記録でもよい",
      title: "権限の設定",
      bodies: ["フローを直した"],
      terms: ["権限", "フロー"],
      expected: true,
    },
    {
      note: "27 1語でも含まなければ落とす",
      title: "権限の設定",
      bodies: [],
      terms: ["権限", "フロー"],
      expected: false,
    },
    {
      note: "28 英字の大文字・小文字は区別しない",
      title: "Apex Trigger",
      bodies: [],
      terms: ["apex"],
      expected: true,
    },
    {
      note: "29 全角の英字はそろえない",
      title: "ＡＰＥＸ",
      bodies: [],
      terms: ["apex"],
      expected: false,
    },
  ])("$note", ({ title, bodies, terms, expected }) => {
    const task = { title, records: bodies.map((body) => ({ body })) };
    expect(matchesAllTerms(task, terms)).toBe(expected);
  });
});

describe("searchBoxValue", () => {
  it.each([
    {
      note: "1 検索結果の画面では q を返す",
      pathname: "/search",
      q: "承認 フロー",
      expected: "承認 フロー",
    },
    { note: "2 q がなければ空", pathname: "/search", q: null, expected: "" },
    { note: "3 ほかの画面では空", pathname: "/tasks", q: "承認", expected: "" },
    {
      note: "4 /search で始まる別の道は空",
      pathname: "/searchx",
      q: "a",
      expected: "",
    },
    {
      note: "5 前後の空白を加工しない",
      pathname: "/search",
      q: "  check ",
      expected: "  check ",
    },
  ])("$note", ({ pathname, q, expected }) => {
    expect(searchBoxValue(pathname, q)).toBe(expected);
  });
});
