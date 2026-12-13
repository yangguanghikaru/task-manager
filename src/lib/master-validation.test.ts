import { describe, expect, it } from "vitest";
import {
  hasSameTagName,
  keywordsFromText,
  keywordsToText,
  validatePersonInput,
  validateProjectInput,
  validateProjectPatch,
  validateTagInput,
  validateTagPatch,
} from "@/lib/master-validation";

const NOT_OBJECT = { ok: false, error: "リクエストの形が正しくありません" };
const NAME_REQUIRED = { ok: false, error: "名前は必須です" };

describe("validateProjectInput", () => {
  it.each([
    {
      no: 1,
      note: "name だけ",
      body: { name: "A社" },
      expected: {
        ok: true,
        data: {
          name: "A社",
          phase: "INITIAL_BUILD",
          plName: null,
          category: "WORK",
        },
      },
    },
    {
      no: 2,
      note: "前後の空白を除く",
      body: { name: " A社 ", phase: "MAINTENANCE", plName: " サンプル1 " },
      expected: {
        ok: true,
        data: {
          name: "A社",
          phase: "MAINTENANCE",
          plName: "サンプル1",
          category: "WORK",
        },
      },
    },
    { no: 3, note: "name がない", body: {}, expected: NAME_REQUIRED },
    {
      no: 4,
      note: "name が空白だけ",
      body: { name: "   " },
      expected: NAME_REQUIRED,
    },
    {
      no: 5,
      note: "name が文字列でない",
      body: { name: 123 },
      expected: NAME_REQUIRED,
    },
    {
      no: 6,
      note: "phase が小文字",
      body: { name: "A社", phase: "maintenance" },
      expected: {
        ok: false,
        error:
          "phase は INITIAL_BUILD / MAINTENANCE / ENHANCEMENT のどれかで指定してください",
      },
    },
    {
      no: 7,
      note: "plName が空白だけ",
      body: { name: "A社", plName: "  " },
      expected: {
        ok: true,
        data: {
          name: "A社",
          phase: "INITIAL_BUILD",
          plName: null,
          category: "WORK",
        },
      },
    },
    {
      no: 8,
      note: "plName が null",
      body: { name: "A社", plName: null },
      expected: {
        ok: true,
        data: {
          name: "A社",
          phase: "INITIAL_BUILD",
          plName: null,
          category: "WORK",
        },
      },
    },
    {
      no: 9,
      note: "plName が文字列でない",
      body: { name: "A社", plName: 1 },
      expected: {
        ok: false,
        error: "plName は文字列で指定してください",
      },
    },
    {
      no: 10,
      note: "status は受け付けない",
      body: { name: "A社", status: "FINISHED" },
      expected: {
        ok: false,
        error: "受け付けない項目が含まれています：status",
      },
    },
  ])("#$no $note", ({ body, expected }) => {
    expect(validateProjectInput(body)).toEqual(expected);
  });

  it("#11 オブジェクトでない（null・配列・文字列）", () => {
    expect(validateProjectInput(null)).toEqual(NOT_OBJECT);
    expect(validateProjectInput([])).toEqual(NOT_OBJECT);
    expect(validateProjectInput("A社")).toEqual(NOT_OBJECT);
  });

  describe("category（区分。ADR-027）", () => {
    const CATEGORY_ERROR = {
      ok: false,
      error: "category は WORK / PERSONAL のどれかで指定してください",
    };

    it("P1: category がなければ業務", () => {
      const result = validateProjectInput({ name: "サンプル案件B" });
      expect(result.ok).toBe(true);
      expect(result.ok && result.data.category).toBe("WORK");
    });

    it("P2: 個人を受け付ける", () => {
      const result = validateProjectInput({
        name: "大学",
        category: "PERSONAL",
      });
      expect(result.ok).toBe(true);
      expect(result.ok && result.data.category).toBe("PERSONAL");
    });

    it("P3: 知らない値は 400", () => {
      expect(validateProjectInput({ name: "大学", category: "HOME" })).toEqual(
        CATEGORY_ERROR,
      );
    });

    it("P4: 文字列でない値も 400", () => {
      expect(validateProjectInput({ name: "大学", category: 1 })).toEqual(
        CATEGORY_ERROR,
      );
    });
  });
});

describe("validatePersonInput", () => {
  it.each([
    {
      no: 12,
      note: "前後の空白を除く",
      body: { name: " サンプル5 " },
      expected: { ok: true, data: { name: "サンプル5" } },
    },
    { no: 13, note: "name がない", body: {}, expected: NAME_REQUIRED },
    { no: 14, note: "name が空", body: { name: "" }, expected: NAME_REQUIRED },
    {
      no: 15,
      note: "isMe は受け付けない",
      body: { name: "サンプル5", isMe: true },
      expected: {
        ok: false,
        error: "受け付けない項目が含まれています：isMe",
      },
    },
  ])("#$no $note", ({ body, expected }) => {
    expect(validatePersonInput(body)).toEqual(expected);
  });

  it("#16 オブジェクトでない（null・配列）", () => {
    expect(validatePersonInput(null)).toEqual(NOT_OBJECT);
    expect(validatePersonInput([])).toEqual(NOT_OBJECT);
  });
});

describe("validateProjectPatch", () => {
  const invalidStatus = {
    ok: false,
    error: "status は IN_PROGRESS / FINISHED のどれかで指定してください",
  };

  it.each([
    {
      no: 1,
      note: "終了にする",
      body: { status: "FINISHED" },
      expected: { ok: true, data: { status: "FINISHED" } },
    },
    {
      no: 2,
      note: "進行中にする",
      body: { status: "IN_PROGRESS" },
      expected: { ok: true, data: { status: "IN_PROGRESS" } },
    },
    {
      no: 3,
      note: "status がない",
      body: {},
      expected: { ok: false, error: "変更する項目がありません" },
    },
    {
      no: 4,
      note: "status が小文字",
      body: { status: "finished" },
      expected: invalidStatus,
    },
    {
      no: 5,
      note: "status が null",
      body: { status: null },
      expected: invalidStatus,
    },
    {
      no: 6,
      note: "status 以外のキーがある",
      body: { status: "FINISHED", name: "A社" },
      expected: {
        ok: false,
        error: "変更できない項目が含まれています：name",
      },
    },
    {
      no: 8,
      note: "メモだけ",
      body: { memo: "概要\n連絡先" },
      expected: { ok: true, data: { memo: "概要\n連絡先" } },
    },
    {
      no: 9,
      note: "空のメモ",
      body: { memo: "" },
      expected: { ok: true, data: { memo: "" } },
    },
    {
      no: 10,
      note: "文字列でないメモ",
      body: { memo: 123 },
      expected: { ok: false, error: "memo は文字列で指定してください" },
    },
    {
      no: 11,
      note: "次回ミーティング日",
      body: { nextMeetingDate: "2026-12-20" },
      expected: { ok: true, data: { nextMeetingDate: "2026-12-20" } },
    },
    {
      no: 12,
      note: "次回ミーティング日を消す",
      body: { nextMeetingDate: null },
      expected: { ok: true, data: { nextMeetingDate: null } },
    },
    {
      no: 13,
      note: "実在しない日付",
      body: { nextMeetingDate: "2026-02-30" },
      expected: {
        ok: false,
        error:
          "日付は YYYY-MM-DD の形式で、2000年以降の実在する日付を指定してください",
      },
    },
    {
      no: 14,
      note: "何もない",
      body: {},
      expected: { ok: false, error: "変更する項目がありません" },
    },
    {
      no: 15,
      note: "状態とメモを一緒に",
      body: { status: "FINISHED", memo: "a" },
      expected: { ok: true, data: { status: "FINISHED", memo: "a" } },
    },
    {
      no: 16,
      note: "変えられない項目",
      body: { name: "x" },
      expected: {
        ok: false,
        error: "変更できない項目が含まれています：name",
      },
    },
  ])("#$no $note", ({ body, expected }) => {
    expect(validateProjectPatch(body)).toEqual(expected);
  });

  it("#7 オブジェクトでない（null・配列）", () => {
    expect(validateProjectPatch(null)).toEqual(NOT_OBJECT);
    expect(validateProjectPatch([])).toEqual(NOT_OBJECT);
  });
});

const KEYWORDS_NOT_STRING_ARRAY = {
  ok: false,
  error: "keywords は文字列の配列で指定してください",
};

describe("validateTagInput", () => {
  it.each([
    {
      no: 1,
      note: "名前とキーワード",
      body: { name: "権限", keywords: ["プロファイル"] },
      expected: {
        ok: true,
        data: { name: "権限", keywords: ["プロファイル"] },
      },
    },
    {
      no: 2,
      note: "名前の前後の空白を除く",
      body: { name: "  権限 ", keywords: [] },
      expected: { ok: true, data: { name: "権限", keywords: [] } },
    },
    {
      no: 3,
      note: "keywords がなければ空の配列",
      body: { name: "権限" },
      expected: { ok: true, data: { name: "権限", keywords: [] } },
    },
    { no: 4, note: "name が空", body: { name: "" }, expected: NAME_REQUIRED },
    {
      no: 5,
      note: "keywords が文字列",
      body: { name: "x", keywords: "a" },
      expected: KEYWORDS_NOT_STRING_ARRAY,
    },
    {
      no: 6,
      note: "keywords に文字列でないもの",
      body: { name: "x", keywords: ["a", 1] },
      expected: KEYWORDS_NOT_STRING_ARRAY,
    },
    {
      no: 7,
      note: "キーワードの前後の空白を除き、空と重複を捨てる",
      body: { name: "x", keywords: [" a ", "", "a", "b"] },
      expected: { ok: true, data: { name: "x", keywords: ["a", "b"] } },
    },
    {
      no: 8,
      note: "知らないキー",
      body: { name: "x", foo: 1 },
      expected: { ok: false, error: "受け付けない項目が含まれています：foo" },
    },
    {
      no: 9,
      note: "オブジェクトでない（null）",
      body: null,
      expected: NOT_OBJECT,
    },
  ])("T$no $note", ({ body, expected }) => {
    expect(validateTagInput(body)).toEqual(expected);
  });
});

describe("validateTagPatch", () => {
  it.each([
    {
      no: 10,
      note: "変更する項目がない",
      body: {},
      expected: { ok: false, error: "変更する項目がありません" },
    },
    {
      no: 11,
      note: "name だけ（keywords は含めない）",
      body: { name: " 新しい " },
      expected: { ok: true, data: { name: "新しい" } },
    },
    {
      no: 12,
      note: "keywords だけ（name は含めない）",
      body: { keywords: ["a"] },
      expected: { ok: true, data: { keywords: ["a"] } },
    },
    { no: 13, note: "name が空", body: { name: "" }, expected: NAME_REQUIRED },
    {
      no: 14,
      note: "知らないキー",
      body: { status: "x" },
      expected: {
        ok: false,
        error: "変更できない項目が含まれています：status",
      },
    },
  ])("T$no $note", ({ body, expected }) => {
    expect(validateTagPatch(body)).toEqual(expected);
  });
});

describe("keywordsToText / keywordsFromText", () => {
  it("T15 キーワード → DB の文字列", () => {
    expect(keywordsToText(["a", "b"])).toBe("a\nb");
  });

  it.each([
    { no: 16, text: "a\nb", expected: ["a", "b"] },
    { no: 17, text: "", expected: [] },
  ])("T$no DB の文字列 → キーワード", ({ text, expected }) => {
    expect(keywordsFromText(text)).toEqual(expected);
  });
});

describe("hasSameTagName", () => {
  it.each([
    {
      no: 18,
      note: "小文字",
      tags: [{ id: 1, name: "Apex" }],
      name: "apex",
      excludeId: undefined,
      expected: true,
    },
    {
      no: 19,
      note: "大文字",
      tags: [{ id: 1, name: "Apex" }],
      name: "APEX",
      excludeId: undefined,
      expected: true,
    },
    {
      no: 20,
      note: "全角・半角は別",
      tags: [{ id: 1, name: "フロー" }],
      name: "ﾌﾛｰ",
      excludeId: undefined,
      expected: false,
    },
    {
      no: 21,
      note: "自分の名前の大文字・小文字を変える",
      tags: [{ id: 1, name: "Apex" }],
      name: "APEX",
      excludeId: 1,
      expected: false,
    },
    {
      no: 22,
      note: "別のタグとはぶつかる",
      tags: [
        { id: 1, name: "Apex" },
        { id: 2, name: "Flow" },
      ],
      name: "apex",
      excludeId: 2,
      expected: true,
    },
    {
      no: 23,
      note: "違う名前",
      tags: [{ id: 1, name: "Apex" }],
      name: "Apex2",
      excludeId: undefined,
      expected: false,
    },
  ])("T$no $note", ({ tags, name, excludeId, expected }) => {
    expect(hasSameTagName(tags, name, excludeId)).toBe(expected);
  });
});
