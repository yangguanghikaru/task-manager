import { describe, expect, it } from "vitest";
import { suggestTags, validateTagIdInput } from "@/lib/task-tags";

const KENGEN = { id: 1, name: "権限", keywords: ["プロファイル"] };

describe("suggestTags", () => {
  it.each([
    {
      no: 1,
      note: "タイトルに名前",
      title: "権限セットを付与",
      bodies: [],
      tags: [KENGEN],
      attached: [],
      expected: [{ tag: KENGEN, matched: "権限" }],
    },
    {
      no: 2,
      note: "記録にキーワード",
      title: "x",
      bodies: ["プロファイルを直した"],
      tags: [KENGEN],
      attached: [],
      expected: [{ tag: KENGEN, matched: "プロファイル" }],
    },
    {
      no: 3,
      note: "もう付いているタグは出さない",
      title: "権限セットを付与",
      bodies: [],
      tags: [KENGEN],
      attached: [1],
      expected: [],
    },
    {
      no: 4,
      note: "英字の大文字・小文字は区別しない（タグに書いたとおりの語を返す）",
      title: "apex trigger",
      bodies: [],
      tags: [{ id: 4, name: "Apex", keywords: ["トリガ"] }],
      attached: [],
      expected: [
        { tag: { id: 4, name: "Apex", keywords: ["トリガ"] }, matched: "Apex" },
      ],
    },
    {
      no: 5,
      note: "一致なし",
      title: "abc",
      bodies: ["def"],
      tags: [KENGEN],
      attached: [],
      expected: [],
    },
    {
      no: 7,
      note: "名前が一致しなければキーワード",
      title: "レポートを作る",
      bodies: [],
      tags: [
        { id: 3, name: "レポート・ダッシュボード", keywords: ["レポート"] },
      ],
      attached: [],
      expected: [
        {
          tag: {
            id: 3,
            name: "レポート・ダッシュボード",
            keywords: ["レポート"],
          },
          matched: "レポート",
        },
      ],
    },
    {
      no: 8,
      note: "全角の英字はそろえない",
      title: "ＡＰＥＸ",
      bodies: [],
      tags: [{ id: 4, name: "Apex", keywords: [] }],
      attached: [],
      expected: [],
    },
    {
      no: 9,
      note: "2つ目の記録の一致",
      title: "x",
      bodies: ["a", "承認プロセスを直した"],
      tags: [{ id: 2, name: "フロー", keywords: ["承認プロセス"] }],
      attached: [],
      expected: [
        {
          tag: { id: 2, name: "フロー", keywords: ["承認プロセス"] },
          matched: "承認プロセス",
        },
      ],
    },
  ])("#$no $note", ({ title, bodies, tags, attached, expected }) => {
    expect(
      suggestTags({
        title,
        recordBodies: bodies,
        tags,
        attachedTagIds: attached,
      }),
    ).toEqual(expected);
  });

  it("#6 タグの並びのまま", () => {
    const result = suggestTags({
      title: "フローと権限",
      recordBodies: [],
      tags: [
        { id: 1, name: "権限", keywords: [] },
        { id: 2, name: "フロー", keywords: [] },
      ],
      attachedTagIds: [],
    });
    expect(result.map((s) => s.tag.id)).toEqual([1, 2]);
  });
});

const TAG_ID_INVALID = {
  ok: false,
  error: "tagId は正の整数で指定してください",
};

describe("validateTagIdInput", () => {
  it.each([
    {
      no: 10,
      note: "正の整数",
      body: { tagId: 1 },
      expected: { ok: true, data: 1 },
    },
    {
      no: 11,
      note: "tagId がない",
      body: {},
      expected: { ok: false, error: "tagId は必須です" },
    },
    {
      no: 12,
      note: "文字列の数字",
      body: { tagId: "1" },
      expected: TAG_ID_INVALID,
    },
    { no: 13, note: "0", body: { tagId: 0 }, expected: TAG_ID_INVALID },
    { no: 14, note: "小数", body: { tagId: 1.5 }, expected: TAG_ID_INVALID },
    {
      no: 15,
      note: "安全な整数ではない",
      body: { tagId: 1e20 },
      expected: TAG_ID_INVALID,
    },
    {
      no: 16,
      note: "知らないキー",
      body: { tagId: 1, x: 1 },
      expected: { ok: false, error: "受け付けない項目が含まれています：x" },
    },
    {
      no: 17,
      note: "オブジェクトでない（null）",
      body: null,
      expected: { ok: false, error: "リクエストの形が正しくありません" },
    },
  ])("#$no $note", ({ body, expected }) => {
    expect(validateTagIdInput(body)).toEqual(expected);
  });
});
