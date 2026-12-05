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

/**
 * 対応記録の本文が、まだ何も書いていない状態か（true なら保存できない）を返す。
 * - 前後の空白と改行を除くと空
 * - 前後の空白と改行を除くと、その種類の型（recordTemplateFor）と同じ（型のまま何も書いていない）。
 *   型が空文字の種類（NEW・RESEARCH）では、この比べ方はしない
 *
 * 理由：最小版には記録の削除がないので、見出しだけの記録を保存すると、あとから消せないため。
 */
export function isRecordBodyBlank(body: string, kind: TaskKindValue): boolean {
  const text = body.trim();
  if (text === "") return true;

  const template = recordTemplateFor(kind).trim();
  return template !== "" && text === template;
}
