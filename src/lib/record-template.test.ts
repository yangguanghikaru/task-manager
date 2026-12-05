import { describe, expect, it } from "vitest";
import {
  hideEmptyTemplateSections,
  isRecordBodyBlank,
  recordTemplateFor,
} from "@/lib/record-template";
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

describe("hideEmptyTemplateSections", () => {
  const ONLY_PHENOMENON =
    "### 現象\n画面が出ない\n\n### 原因\n\n### 対処\n\n### 影響範囲\n";
  const ALL_WRITTEN =
    "### 現象\nA\n\n### 原因\nB\n\n### 対処\nC\n\n### 影響範囲\nD\n";
  const CUSTOM_HEADING = "### 現象\nA\n\n### メモ\n";
  const SUB_HEADING = "### 原因\n\n#### 詳細\nX\n";

  it.each<{
    no: number;
    note: string;
    body: string;
    kind: TaskKindValue;
    expected: string;
  }>([
    {
      no: 1,
      note: "型のまま（全部空）",
      body: recordTemplateFor("FIX"),
      kind: "FIX",
      expected: "",
    },
    {
      no: 2,
      note: "現象だけ書いた",
      body: ONLY_PHENOMENON,
      kind: "FIX",
      expected: "### 現象\n画面が出ない\n",
    },
    {
      no: 3,
      note: "全部書いた",
      body: ALL_WRITTEN,
      kind: "FIX",
      expected: ALL_WRITTEN,
    },
    {
      no: 4,
      note: "真ん中だけ空",
      body: "### 現象\nA\n\n### 原因\n\n### 対処\nB\n\n### 影響範囲\nC\n",
      kind: "FIX",
      expected: "### 現象\nA\n\n### 対処\nB\n\n### 影響範囲\nC\n",
    },
    {
      no: 5,
      note: "空白だけの行も空として扱う",
      body: "### 現象\nA\n\n### 原因\n   \n",
      kind: "FIX",
      expected: "### 現象\nA\n",
    },
    {
      no: 6,
      note: "型にない見出しは空でも残す",
      body: CUSTOM_HEADING,
      kind: "FIX",
      expected: CUSTOM_HEADING,
    },
    {
      no: 7,
      note: "#### の小見出しは中身として扱う",
      body: SUB_HEADING,
      kind: "FIX",
      expected: SUB_HEADING,
    },
    {
      no: 8,
      note: "新規では何もしない",
      body: ONLY_PHENOMENON,
      kind: "NEW",
      expected: ONLY_PHENOMENON,
    },
  ])("#$no $note", ({ body, kind, expected }) => {
    expect(hideEmptyTemplateSections(body, kind)).toBe(expected);
  });
});
