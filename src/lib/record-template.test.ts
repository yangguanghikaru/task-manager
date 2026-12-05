import { describe, expect, it } from "vitest";
import { isRecordBodyBlank, recordTemplateFor } from "@/lib/record-template";
import type { TaskKindValue } from "@/lib/labels";

describe("recordTemplateFor", () => {
  it.each<{ no: number; note: string; kind: TaskKindValue; expected: string }>([
    {
      no: 1,
      note: "修正は型を返す",
      kind: "FIX",
      expected: "### 現象\n\n### 原因\n\n### 対処\n\n### 影響範囲\n",
    },
    { no: 2, note: "新規は空", kind: "NEW", expected: "" },
    { no: 3, note: "調査は空", kind: "RESEARCH", expected: "" },
  ])("#$no $note", ({ kind, expected }) => {
    expect(recordTemplateFor(kind)).toBe(expected);
  });
});

describe("isRecordBodyBlank", () => {
  it.each<{
    no: number;
    note: string;
    body: string;
    kind: TaskKindValue;
    expected: boolean;
  }>([
    { no: 1, note: "空", body: "", kind: "NEW", expected: true },
    {
      no: 2,
      note: "空白と改行だけ",
      body: " \n\t",
      kind: "NEW",
      expected: true,
    },
    { no: 3, note: "本文がある", body: "メモ", kind: "NEW", expected: false },
    { no: 4, note: "修正で空", body: "", kind: "FIX", expected: true },
    {
      no: 5,
      note: "修正の型のまま",
      body: recordTemplateFor("FIX"),
      kind: "FIX",
      expected: true,
    },
    {
      no: 6,
      note: "型の後ろに改行と空白が増えただけ",
      body: recordTemplateFor("FIX") + "\n  \n",
      kind: "FIX",
      expected: true,
    },
    {
      no: 7,
      note: "型に本文を書いた",
      body: "### 現象\n画面が出ない\n\n### 原因\n\n### 対処\n\n### 影響範囲\n",
      kind: "FIX",
      expected: false,
    },
    {
      no: 8,
      note: "新規で修正の型と同じ文字（型が空の種類では比べない）",
      body: recordTemplateFor("FIX"),
      kind: "NEW",
      expected: false,
    },
  ])("#$no $note", ({ body, kind, expected }) => {
    expect(isRecordBodyBlank(body, kind)).toBe(expected);
  });
});
