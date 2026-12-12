// タスクの技術タグ（F11、ADR-024）の入力チェックと、候補の求め方。Prisma は import しない
import { containsTerm } from "@/lib/search";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

/**
 * POST /api/tasks/[id]/tags の中身 { tagId } を調べる（形 → 知らないキー → tagId の順）。
 * tagId は 1 以上の安全な整数だけ。文字列の数字は受け付けない（parseFixOfId と同じ規則）
 */
export function validateTagIdInput(body: unknown): Result<number> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { ok: false, error: "リクエストの形が正しくありません" };
  }

  const otherKeys = Object.keys(body).filter((key) => key !== "tagId");
  if (otherKeys.length > 0) {
    return {
      ok: false,
      error: `受け付けない項目が含まれています：${otherKeys.join(", ")}`,
    };
  }

  if (!("tagId" in body) || body.tagId === undefined) {
    return { ok: false, error: "tagId は必須です" };
  }
  const tagId = body.tagId;
  if (typeof tagId !== "number" || !Number.isSafeInteger(tagId) || tagId < 1) {
    return { ok: false, error: "tagId は正の整数で指定してください" };
  }
  return { ok: true, data: tagId };
}

export type SuggestableTag = { id: number; name: string; keywords: string[] };
export type TagSuggestion<T extends SuggestableTag> = {
  tag: T;
  matched: string;
};

/**
 * タグの候補を求める。タスクのタイトルか、対応記録の本文のどれかに、タグの名前かキーワードが含まれていたら候補にする。
 * - もう付いているタグは出さない
 * - 比べ方は検索と同じ（英字の大文字・小文字だけをそろえる。containsTerm）
 * - 並びは、渡したタグの順のまま
 * - matched は一致した語（タグに書いたとおり）。名前を先に、次にキーワードを順に調べ、最初に一致したもの
 */
export function suggestTags<T extends SuggestableTag>(input: {
  title: string;
  recordBodies: string[];
  tags: T[];
  attachedTagIds: number[];
}): TagSuggestion<T>[] {
  const texts = [input.title, ...input.recordBodies];
  const attached = new Set(input.attachedTagIds);
  const suggestions: TagSuggestion<T>[] = [];
  for (const tag of input.tags) {
    if (attached.has(tag.id)) continue;
    const matched = [tag.name, ...tag.keywords].find((word) =>
      texts.some((text) => containsTerm(text, word)),
    );
    if (matched !== undefined) suggestions.push({ tag, matched });
  }
  return suggestions;
}
