import { describe, expect, it } from "vitest";
import {
  validatePersonInput,
  validateProjectInput,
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
