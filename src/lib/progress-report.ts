// 進捗報告（M6）の報告文を作る関数。DB は読まない（並べ替えと対象の選び方は API で行う）
import { getTodayInTokyo } from "@/lib/date";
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

/**
 * 進捗報告で「前回の報告のあと」とみなす日時を返す（ADR-023）。
 * 報告したことがあれば、最後に報告した日時。なければ、now の日本時間での今日の 0 時（UTC では前日の 15:00）
 */
export function reportSince(lastReportedAt: Date | null, now: Date): Date {
  if (lastReportedAt !== null) return lastReportedAt;
  // 日本時間の今日の日付は getTodayInTokyo で求め（日本時間の計算を1か所にするため）、その日の 0 時（+09:00）にする
  return new Date(`${getTodayInTokyo(now)}T00:00:00+09:00`);
}

// selectReportTasks の入力の1件。項目名は schema.prisma の Task・Record に合わせる
export type ReportTaskInput = {
  id: number;
  title: string;
  status: TodayTaskStatus;
  reported: boolean;
  records: { body: string; createdAt: Date }[];
};

// 報告の対象のタスクの1件（buildProgressReport に、そのまま渡せる）
export type ReportTask = ProgressReportItem & { id: number };

/**
 * 進捗報告の対象のタスクを選ぶ（ADR-023）。
 * - 対象：① 完了していて、未報告のタスク ② 完了していないタスクのうち、since より後（等しいものは含めない）の記録があるもの
 * - urls：since より後の記録だけを、作った日時の古い順に並べて、本文から取り出す
 * - 並び：完了が先、次にそれ以外。それぞれ id の小さい順
 * 入力の配列と records は書き換えない（並べ替えは、コピーに対して行う）
 */
export function selectReportTasks(
  tasks: ReportTaskInput[],
  since: Date,
): ReportTask[] {
  const selected: ReportTask[] = [];
  for (const task of tasks) {
    const recent = task.records
      .filter((r) => r.createdAt.getTime() > since.getTime())
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const finished = task.status === "FINISHED";
    const isTarget = finished ? !task.reported : recent.length > 0;
    if (!isTarget) continue;
    selected.push({
      id: task.id,
      title: task.title,
      status: task.status,
      urls: extractUrls(recent.map((r) => r.body)),
    });
  }

  const rank = (t: ReportTask) => (t.status === "FINISHED" ? 0 : 1);
  return selected.sort((a, b) => rank(a) - rank(b) || a.id - b.id);
}

/**
 * 進捗報告の画面に、そのプロジェクトを出すかどうか（ADR-023）。
 * 進行中は、報告するタスクがなくても出す（画面で「報告することはありません」と「タスクを追加」を出すため）。
 * 終了したプロジェクトは、報告するタスクが1件以上あるときだけ出す。
 * 個人のプロジェクト（category が PERSONAL）は、進行中でも出さない（ADR-027）
 */
export function isProjectInReport(
  status: "IN_PROGRESS" | "FINISHED",
  taskCount: number,
  category: "WORK" | "PERSONAL",
): boolean {
  // 個人のプロジェクト（大学の課題・家の用事など）は、会社への報告に出さない（ADR-027）
  if (category === "PERSONAL") return false;
  return status === "IN_PROGRESS" || taskCount > 0;
}

// POST /api/report/mark-reported で受け取る中身。形を調べ、整えたあとの値
export type MarkReportedInput = {
  projectId: number;
  taskIds: number[]; // 空でもよい（報告するタスクがなくても、最後に報告した日時は進める）
  reportedAt: Date;
};

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

const MARK_REPORTED_KEYS = ["projectId", "taskIds", "reportedAt"];

// 1以上の安全な整数（文字列の数字は受け付けない。task-validation.ts の parseFixOfId と同じ）
const isPositiveSafeInteger = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 1;

/**
 * 報告済みにするリクエストの中身を調べる（DB は見ない。ADR-023）。
 * 形 → 知らないキー → projectId → taskIds → reportedAt の順に調べ、
 * 正しくないときは、最初に見つかった問題のエラー文を返す（返す形と文は master-validation.ts に合わせる）。
 * reportedAt は Date で読める文字列で、now より後（未来）は不可。now と同じは可。
 * プロジェクトやタスクが存在するか、タスクがそのプロジェクトのものかは、route が行う。
 */
export function validateMarkReportedInput(
  body: unknown,
  now: Date,
): Result<MarkReportedInput> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { ok: false, error: "リクエストの形が正しくありません" };
  }

  const otherKeys = Object.keys(body).filter(
    (key) => !MARK_REPORTED_KEYS.includes(key),
  );
  if (otherKeys.length > 0) {
    return {
      ok: false,
      error: `受け付けない項目が含まれています：${otherKeys.join(", ")}`,
    };
  }

  const fields = body as Record<string, unknown>;
  if (!isPositiveSafeInteger(fields.projectId)) {
    return { ok: false, error: "projectId は正の整数で指定してください" };
  }
  const { taskIds } = fields;
  if (!Array.isArray(taskIds) || !taskIds.every(isPositiveSafeInteger)) {
    return {
      ok: false,
      error: "taskIds は正の整数の配列で指定してください",
    };
  }

  const reportedAt =
    typeof fields.reportedAt === "string" ? new Date(fields.reportedAt) : null;
  if (reportedAt === null || Number.isNaN(reportedAt.getTime())) {
    return { ok: false, error: "reportedAt は日時で指定してください" };
  }
  if (reportedAt.getTime() > now.getTime()) {
    return { ok: false, error: "reportedAt に未来の日時は指定できません" };
  }

  return {
    ok: true,
    data: { projectId: fields.projectId, taskIds, reportedAt },
  };
}

/**
 * 報告したあとの「最後に報告した日時」を返す（ADR-023）。current と reportedAt の新しいほう。
 * current が null（初めての報告）なら reportedAt。
 * 古い画面から報告しても、日時が前に戻らないようにするため（戻すと、報告済みの記録がまた対象になる）
 */
export function nextLastReportedAt(
  current: Date | null,
  reportedAt: Date,
): Date {
  if (current === null) return reportedAt;
  return current.getTime() >= reportedAt.getTime() ? current : reportedAt;
}
