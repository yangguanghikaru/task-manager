import { describe, expect, it } from "vitest";
import { validateRecordInput } from "@/lib/record-validation";

const NOT_OBJECT = { ok: false, error: "リクエストの形が正しくありません" };
const BODY_REQUIRED = { ok: false, error: "body は必須です" };
const BODY_NOT_STRING = { ok: false, error: "body は文字列で指定してください" };

describe("validateRecordInput", () => {
  it.each([
    {
      no: 1,
      note: "正しい本文",
      body: { body: "# 現象\n画面が出ない" },
      expected: { ok: true, data: { body: "# 現象\n画面が出ない" } },
    },
    {
      no: 2,
      note: "前後の空白を消さない",
      body: { body: "  - 手順1\n" },
      expected: { ok: true, data: { body: "  - 手順1\n" } },
    },
    { no: 3, note: "空文字", body: { body: "" }, expected: BODY_REQUIRED },
    {
      no: 4,
      note: "空白と改行だけ",
      body: { body: " \n\t " },
      expected: BODY_REQUIRED,
    },
    { no: 5, note: "body がない", body: {}, expected: BODY_REQUIRED },
    {
      no: 6,
      note: "文字列でない",
      body: { body: 123 },
      expected: BODY_NOT_STRING,
    },
    { no: 7, note: "null", body: null, expected: NOT_OBJECT },
    { no: 8, note: "配列", body: [], expected: NOT_OBJECT },
    {
      no: 9,
      note: "知らないキー",
      body: { body: "a", taskId: 2 },
      expected: {
        ok: false,
        error: "受け付けない項目が含まれています：taskId",
      },
    },
    {
      no: 10,
      note: "body が null",
      body: { body: null },
      expected: BODY_NOT_STRING,
    },
  ])("#$no $note", ({ body, expected }) => {
    expect(validateRecordInput(body)).toEqual(expected);
  });
});
