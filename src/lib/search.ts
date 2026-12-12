// 検索（F10、S4）の判定と表示の部品。DB は読まない（候補は API が Prisma の contains で絞る。ADR-009）
import type { TodayTaskStatus } from "@/lib/today-tasks";

// 抜粋で、一致した語の前後に残す文字数
const EXCERPT_RADIUS = 30;

/**
 * 比べるための文字列にする。比べ方の規則は、この関数だけで決める（ADR-009 の追記）。
 * 英字は A〜Z だけを小文字にそろえる（SQLite の LIKE と同じ）。全角の英字や、ほかの文字はそのまま。
 * 文字数は変わらないので、返した文字列の位置は、元の文字列の位置としても使える
 */
export function foldAsciiCase(text: string): string {
  return text.replace(/[A-Z]/g, (c) => c.toLowerCase());
}

/**
 * text が term を含むか（foldAsciiCase の規則で比べる）。
 * 技術タグの候補（src/lib/task-tags.ts）も、検索と同じ比べ方にするため、これを使う
 */
export function containsTerm(text: string, term: string): boolean {
  return foldAsciiCase(text).includes(foldAsciiCase(term));
}

/**
 * 検索欄の文字列を、検索語の配列にする。
 * 半角・全角の空白で区切り、空の語は捨て、まったく同じ語は1つにする（順番は最初に出てきた順）
 */
export function parseSearchQuery(q: string): string[] {
  const terms = q.split(/[ 　]+/).filter((term) => term !== "");
  return [...new Set(terms)];
}

/**
 * ヘッダーの検索ボックスに入れておく値。S4（/search）では今の q をそのまま返し（なければ ""）、
 * ほかの画面では "" を返す。q は加工しない（前後の空白もそのまま）
 */
export function searchBoxValue(pathname: string, q: string | null): string {
  return pathname === "/search" ? (q ?? "") : "";
}

/**
 * どの語も、タイトルか、どれかの記録の本文に含まれているか（語ごとに、タイトルでも記録でもよい）。
 * DB の LIKE では % と _ が文字そのものとして扱われないので、候補をここで確かめ直す
 */
export function matchesAllTerms(
  task: { title: string; records: { body: string }[] },
  terms: string[],
): boolean {
  return terms.every(
    (term) =>
      containsTerm(task.title, term) ||
      task.records.some((record) => containsTerm(record.body, term)),
  );
}

export type HighlightPart = { text: string; match: boolean };

/**
 * 文字列を、検索語に一致する部分（match: true）とそれ以外に分ける。画面は match の部分を <mark> で囲む。
 * 左から順に探し、同じ位置で複数の語が一致したら長いほうを取る
 */
export function highlightParts(text: string, terms: string[]): HighlightPart[] {
  const folded = foldAsciiCase(text);
  const foldedTerms = terms.map(foldAsciiCase).filter((t) => t !== "");
  const parts: HighlightPart[] = [];
  let plainStart = 0; // まだ parts に入れていない、一致しない部分の始まり
  let i = 0;
  while (i < text.length) {
    const length = longestMatchAt(folded, foldedTerms, i);
    if (length === 0) {
      i++;
      continue;
    }
    if (plainStart < i) {
      parts.push({ text: text.slice(plainStart, i), match: false });
    }
    parts.push({ text: text.slice(i, i + length), match: true });
    i += length;
    plainStart = i;
  }
  if (plainStart < text.length) {
    parts.push({ text: text.slice(plainStart), match: false });
  }
  return parts;
}

// folded の index の位置で一致する語のうち、一番長いものの長さ（一致しなければ 0）
function longestMatchAt(
  folded: string,
  foldedTerms: string[],
  index: number,
): number {
  let longest = 0;
  for (const term of foldedTerms) {
    if (term.length > longest && folded.startsWith(term, index)) {
      longest = term.length;
    }
  }
  return longest;
}

// 各行の先頭の Markdown の記号：見出し（# 1〜6個と空白）、箇条書き（- * + と空白）、
// 番号付き（数字. と空白）、引用（> と空白0〜1個）。行の途中の記号と、後ろに空白のない # は対象外
const LINE_MARKER = /^(?:#{1,6}[ \t]+|[-*+][ \t]+|\d+\.[ \t]+|>[ \t]?)/gm;

/**
 * 記録の本文から、抜粋を作る。各行の先頭の Markdown の記号を外し、改行は、続いていても半角空白1つにする。
 * 最初に一致した位置（どの語でもよい）の前後 30 文字を残し、切ったほうに「…」をつける。
 * 切れ目がサロゲートペアの間に来たら、その文字を丸ごと含める。
 * どの語も含まなければ null（外した記号だけに一致する語でも null になる）
 */
export function buildExcerpt(body: string, terms: string[]): string | null {
  // 記号を外してから、続いた改行（空行）も、まとめて半角空白1つにする
  const text = body.replace(LINE_MARKER, "").replace(/(?:\r\n|\r|\n)+/g, " ");
  const folded = foldAsciiCase(text);
  const foldedTerms = terms.map(foldAsciiCase).filter((t) => t !== "");

  let start = -1;
  for (const term of foldedTerms) {
    const index = folded.indexOf(term);
    if (index !== -1 && (start === -1 || index < start)) start = index;
  }
  if (start === -1) return null;

  const end = start + longestMatchAt(folded, foldedTerms, start);
  let from = Math.max(0, start - EXCERPT_RADIUS);
  let to = Math.min(text.length, end + EXCERPT_RADIUS);
  // 切れ目がサロゲートペア（絵文字など、2つで1文字になる UTF-16 の値）の間なら、その文字を丸ごと含める
  const fromCode = text.charCodeAt(from);
  if (from > 0 && fromCode >= 0xdc00 && fromCode <= 0xdfff) from -= 1;
  const lastCode = text.charCodeAt(to - 1);
  if (to < text.length && lastCode >= 0xd800 && lastCode <= 0xdbff) to += 1;
  return (
    (from > 0 ? "…" : "") + text.slice(from, to) + (to < text.length ? "…" : "")
  );
}

/**
 * 抜粋に使う記録を選ぶ。どれかの語を含む記録のうち、作成日時が一番新しいもの
 * （同じ日時なら id の大きいほう）。どれも含まなければ null
 */
export function pickExcerptRecord<
  T extends { id: number; body: string; createdAt: Date },
>(records: T[], terms: string[]): T | null {
  let picked: T | null = null;
  for (const record of records) {
    if (!terms.some((term) => containsTerm(record.body, term))) continue;
    if (picked === null || compareNewest(record, picked) < 0) picked = record;
  }
  return picked;
}

// 新しいほうを前にする比べ方（日時が同じなら id の大きいほうを前に）
function compareNewest(
  a: { id: number; createdAt: Date },
  b: { id: number; createdAt: Date },
): number {
  return b.createdAt.getTime() - a.createdAt.getTime() || b.id - a.id;
}

// タスクの並びに使う日時。記録の作成日時のうち一番新しいもの。記録がなければタスクの登録日時。
// 「同じ技術タグのタスク」の並び（src/lib/related-tasks.ts）でも使う
export function latestActivity(task: {
  createdAt: Date;
  records: { createdAt: Date }[];
}): Date {
  if (task.records.length === 0) return task.createdAt;
  return new Date(Math.max(...task.records.map((r) => r.createdAt.getTime())));
}

/**
 * 検索結果のタスクを、新しい順に並べる（新しい配列を返す）。
 * 日時は latestActivity。同じ日時なら id の大きい順
 */
export function sortSearchTasks<
  T extends { id: number; createdAt: Date; records: { createdAt: Date }[] },
>(tasks: T[]): T[] {
  return [...tasks].sort((a, b) =>
    compareNewest(
      { id: a.id, createdAt: latestActivity(a) },
      { id: b.id, createdAt: latestActivity(b) },
    ),
  );
}

// API が DB から読む、検索の候補の1件
export type SearchCandidate = {
  id: number;
  title: string;
  status: TodayTaskStatus;
  createdAt: Date;
  project: { name: string };
  records: { id: number; body: string; createdAt: Date }[];
  tags: { id: number; name: string }[]; // id の順
};

// GET /api/search の結果の1件
export type SearchResult = {
  id: number;
  title: string;
  status: TodayTaskStatus;
  projectName: string;
  excerpt: string | null; // タイトルだけが一致したときは null
  tags: { id: number; name: string }[]; // id の順
};

/**
 * 候補を確かめ直し、並べ、画面に出す形にする
 */
export function buildSearchResults(
  candidates: SearchCandidate[],
  terms: string[],
): SearchResult[] {
  const matched = candidates.filter((task) => matchesAllTerms(task, terms));
  return sortSearchTasks(matched).map((task) => {
    const record = pickExcerptRecord(task.records, terms);
    return {
      id: task.id,
      title: task.title,
      status: task.status,
      projectName: task.project.name,
      excerpt: record === null ? null : buildExcerpt(record.body, terms),
      tags: task.tags,
    };
  });
}
