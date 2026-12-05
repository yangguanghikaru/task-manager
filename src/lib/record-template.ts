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

// 区切りの終わりにする見出しの行（# が1〜3個と空白で始まる）。#### 以下は中身として扱う
const SECTION_HEADING = /^#{1,3}\s/;

/**
 * 表示用に、型の見出しのうち、何も書かれていないものを取り除いた本文を返す（保存する本文は変えない）。
 * - 型の見出しの行（その種類の型の中の "### " で始まる行と、まったく同じ行）から、
 *   次の見出しの行（SECTION_HEADING）の手前、または最後までを1つの区切りとする
 * - 区切りの中で、見出しの行のほかがすべて空白だけ（空の行も含む）なら、見出しの行ごと取り除く。それ以外は変えない
 * - 型にない見出しは、取り除かない（区切りの終わりにはなる）
 * - 型が空文字の種類（NEW・RESEARCH）は、本文をそのまま返す
 *
 * 理由：修正の型で書かなかった見出しを、一覧で見せないため。
 * 本文は DB にそのまま残す（記録の編集を作ったとき、続きを書けるように）。
 */
export function hideEmptyTemplateSections(
  body: string,
  kind: TaskKindValue,
): string {
  const template = recordTemplateFor(kind);
  if (template === "") return body;

  const templateHeadings = new Set(
    template.split("\n").filter((line) => line.startsWith("### ")),
  );
  const lines = body.split("\n");
  const kept: string[] = [];

  let i = 0;
  while (i < lines.length) {
    if (!templateHeadings.has(lines[i])) {
      kept.push(lines[i]);
      i++;
      continue;
    }
    // 型の見出しの行：次の見出しの行の手前（または最後）までを1つの区切りにする
    let end = i + 1;
    while (end < lines.length && !SECTION_HEADING.test(lines[end])) end++;
    const section = lines.slice(i, end);
    if (section.slice(1).some((line) => line.trim() !== "")) {
      kept.push(...section);
    }
    i = end;
  }
  return kept.join("\n");
}
