import { describe, expect, it } from "vitest";
import {
  keywordsFromText,
  keywordsToText,
  validatePersonInput,
  validateProjectInput,
  validateProjectPatch,
  validateTagInput,
  validateTagPatch,
} from "@/lib/master-validation";

const NOT_OBJECT = { ok: false, error: "リクエストの形が正しくありません" };
const NAME_REQUIRED = { ok: false, error: "name は必須です" };

describe("validateProjectInput", () => {
  it.each([
    {
      no: 1,
      note: "name だけ",
      body: { name: "A社" },
      expected: {
        ok: true,
        data: { name: "A社", phase: "INITIAL_BUILD", plName: null },
      },
    },
    {
      no: 2,
      note: "前後の空白を除く",
      body: { name: " A社 ", phase: "MAINTENANCE", plName: " サンプル1 " },
      expected: {
        ok: true,
        data: { name: "A社", phase: "MAINTENANCE", plName: "サンプル1" },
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
        data: { name: "A社", phase: "INITIAL_BUILD", plName: null },
      },
    },
    {
      no: 8,
      note: "plName が null",
      body: { name: "A社", plName: null },
      expected: {
        ok: true,
        data: { name: "A社", phase: "INITIAL_BUILD", plName: null },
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
      expected: { ok: true, status: "FINISHED" },
    },
    {
      no: 2,
      note: "進行中にする",
      body: { status: "IN_PROGRESS" },
      expected: { ok: true, status: "IN_PROGRESS" },
    },
    {
      no: 3,
      note: "status がない",
      body: {},
      expected: { ok: false, error: "status は必須です" },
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
