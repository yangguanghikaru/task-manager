// 新しい対応記録の入力欄に、最初から入れる型（テンプレート）。要件定義書 F7（Prisma を import しない）
import type { TaskKindValue } from "@/lib/labels";

// 種類ごとの型。種類が増えたときに書き漏れると、型チェックでエラーになる
const TEMPLATES: Record<TaskKindValue, string> = {
  FIX: "### 現象\n\n### 原因\n\n### 対処\n\n### 影響範囲\n",
  NEW: "",
  RESEARCH: "",
};

/** タスクの種類に合う、対応記録の型を返す。型がない種類は空文字を返す。 */
export function recordTemplateFor(kind: TaskKindValue): string {
  return TEMPLATES[kind];
}
