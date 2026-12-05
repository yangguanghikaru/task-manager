import { describe, expect, it } from "vitest";
import { recordTemplateFor } from "@/lib/record-template";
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
