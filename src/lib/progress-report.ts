// 進捗報告（M6）の報告文を作る関数。DB は読まない（並べ替えと対象の選び方は API で行う）
import { TASK_STATUS_LABELS } from "@/lib/labels";
import type { TodayTaskStatus } from "@/lib/today-tasks";

// http:// か https:// のあとに、空白でない ASCII の文字が続く部分（大文字・小文字は区別しない）。
// < > ( ) [ ] " ' ` は含めない（Markdown のリンク [文字](URL) や <URL> から、URL だけを取るため）。
// 日本語などの ASCII でない文字が来たら、そこで終わる
const URL_PATTERN = /https?:\/\/[^\x00-\x20\x7F-\uFFFF<>()[\]"'`]+/gi;

// URL の最後についた句読点（文の終わりの「.」など）は外す
const TRAILING_PUNCTUATION = /[.,;:!?]+$/;

/**
 * 対応記録の本文の配列から、URL を取り出す。
 * 見つけた文字のまま返す。同じ URL は1回だけで、順番は最初に出てきた順
 */
export function extractUrls(bodies: string[]): string[] {
  const urls = new Set<string>(); // Set は、足した順を保つ
  for (const body of bodies) {
    for (const match of body.matchAll(URL_PATTERN)) {
      urls.add(match[0].replace(TRAILING_PUNCTUATION, ""));
    }
  }
  return [...urls];
}

export type ProgressReportItem = {
  title: string;
  status: TodayTaskStatus;
  urls: string[];
};

/**
 * 進捗報告の文を作る。items は渡された順のまま番号をつける（タイトルは trim しない）。
 * items が空なら "" を返す
 */
export function buildProgressReport(items: ProgressReportItem[]): string {
  if (items.length === 0) return "";

  const lines = items.flatMap((item, i) => [
    `${i + 1}. ${item.title}（${TASK_STATUS_LABELS[item.status]}）`,
    ...item.urls.map((url) => `   ${url}`),
  ]);
  return [
    "お疲れ様です。進捗報告です。",
    "",
    ...lines,
    "",
    "ご確認よろしくお願いいたします。",
  ].join("\n");
}
