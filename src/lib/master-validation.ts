// プロジェクト・人・技術タグ（マスタ）の入力チェックのうち、DB を使わずに判定できるもの（Prisma を import しない）。
// 同じ名前がすでにあるかは、DB を見ないと分からない。技術タグだけは、route が読んだタグの一覧を受け取って比べる（hasSameTagName）
import { foldAsciiCase } from "@/lib/search";
import { parseOptionalDate } from "@/lib/task-validation";

// ProjectPhase（schema.prisma）と同じ値
const PROJECT_PHASES = ["INITIAL_BUILD", "MAINTENANCE", "ENHANCEMENT"] as const;
export type ProjectPhaseValue = (typeof PROJECT_PHASES)[number];

// ProjectCategory（schema.prisma）と同じ値（業務／個人。ADR-027）
export const PROJECT_CATEGORIES = ["WORK", "PERSONAL"] as const;
export type ProjectCategoryValue = (typeof PROJECT_CATEGORIES)[number];

// ProjectStatus（schema.prisma）と同じ値
const PROJECT_STATUSES = ["IN_PROGRESS", "FINISHED"] as const;
export type ProjectStatusValue = (typeof PROJECT_STATUSES)[number];

export type ProjectInput = {
  name: string;
  phase: ProjectPhaseValue;
  plName: string | null;
  category: ProjectCategoryValue;
};
export type PersonInput = { name: string };

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

/**
 * プロジェクトを追加するリクエストの中身を調べる。
 * 正しくないときは、最初に見つかった問題のエラー文を返す。
 * status は受け付けない（追加するプロジェクトは、いつも進行中）。
 * category がなければ業務（WORK）。個人（PERSONAL）でも phase・plName は今までどおり受け取る（画面で隠す。ADR-027）
 */
export function validateProjectInput(body: unknown): Result<ProjectInput> {
  const base = validateNameAndKeys(body, [
    "name",
    "phase",
    "plName",
    "category",
  ]);
  if (!base.ok) return base;
  const { name, fields } = base.data;

  const phaseInput =
    fields.phase === undefined ? "INITIAL_BUILD" : fields.phase;
  const phase = PROJECT_PHASES.find((p) => p === phaseInput);
  if (phase === undefined) {
    return {
      ok: false,
      error: `phase は ${PROJECT_PHASES.join(" / ")} のどれかで指定してください`,
    };
  }

  const plName = fields.plName ?? "";
  if (typeof plName !== "string") {
    return { ok: false, error: "plName は文字列で指定してください" };
  }

  const categoryInput =
    fields.category === undefined ? "WORK" : fields.category;
  const category = PROJECT_CATEGORIES.find((c) => c === categoryInput);
  if (category === undefined) {
    return {
      ok: false,
      error: `category は ${PROJECT_CATEGORIES.join(" / ")} のどれかで指定してください`,
    };
  }

  // 空白だけの plName は、入力なし（null）として扱う
  return {
    ok: true,
    data: { name, phase, plName: plName.trim() || null, category },
  };
}

/**
 * 人を追加するリクエストの中身を調べる。
 * 正しくないときは、最初に見つかった問題のエラー文を返す。
 * isMe は受け付けない（追加する人は、いつも自分以外）。
 */
export function validatePersonInput(body: unknown): Result<PersonInput> {
  const base = validateNameAndKeys(body, ["name"]);
  if (!base.ok) return base;
  return { ok: true, data: { name: base.data.name } };
}

/** PATCH /api/projects/[id] で変えられる項目。送ったキーだけを持つ（省略したキーは変えない） */
export type ProjectPatch = {
  status?: ProjectStatusValue;
  memo?: string;
  nextMeetingDate?: string | null;
};

const PROJECT_PATCH_KEYS = ["status", "memo", "nextMeetingDate"];

/**
 * PATCH /api/projects/[id] のリクエストの中身を調べる。status・memo・nextMeetingDate を変えられる（1つ以上）。
 * 正しくないときは、最初に見つかった問題のエラー文を返す（形 → 知らないキー → キーが1つもない → status → memo → nextMeetingDate の順）。
 * - memo：文字列だけ。加工しない（空も可。Markdown の先頭の字下げに意味があるため、trim もしない）
 * - nextMeetingDate：null（消す）か、タスクの日付と同じ規則の "YYYY-MM-DD"（parseOptionalDate）
 * 未完了のタスクがあるか（終了にするとき）は、DB を見ないと分からないので、ここでは扱わない。
 */
export function validateProjectPatch(body: unknown): Result<ProjectPatch> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { ok: false, error: "リクエストの形が正しくありません" };
  }

  const otherKeys = Object.keys(body).filter(
    (key) => !PROJECT_PATCH_KEYS.includes(key),
  );
  if (otherKeys.length > 0) {
    return {
      ok: false,
      error: `変更できない項目が含まれています：${otherKeys.join(", ")}`,
    };
  }
  if (Object.keys(body).length === 0) {
    return { ok: false, error: "変更する項目がありません" };
  }

  const data: ProjectPatch = {};
  if ("status" in body) {
    const status = PROJECT_STATUSES.find((s) => s === body.status);
    if (status === undefined) {
      return {
        ok: false,
        error: `status は ${PROJECT_STATUSES.join(" / ")} のどれかで指定してください`,
      };
    }
    data.status = status;
  }
  if ("memo" in body) {
    if (typeof body.memo !== "string") {
      return { ok: false, error: "memo は文字列で指定してください" };
    }
    data.memo = body.memo;
  }
  if ("nextMeetingDate" in body) {
    const date = parseOptionalDate(body.nextMeetingDate);
    if (!date.ok) return date;
    data.nextMeetingDate = date.value;
  }
  return { ok: true, data };
}

export type TagInput = { name: string; keywords: string[] };
export type TagPatch = { name?: string; keywords?: string[] };

/**
 * 技術タグを追加するリクエストの中身を調べる（形 → 知らないキー → name → keywords の順）。
 * keywords がなければ空の配列。キーワードは normalizeKeywords で整える
 */
export function validateTagInput(body: unknown): Result<TagInput> {
  const base = validateNameAndKeys(body, ["name", "keywords"]);
  if (!base.ok) return base;
  const { name, fields } = base.data;

  const keywords = normalizeKeywords(fields.keywords ?? []);
  if (keywords === null) return KEYWORDS_ERROR;
  return { ok: true, data: { name, keywords } };
}

/**
 * PATCH /api/tags/[id] のリクエストの中身を調べる（形 → 知らないキー → 項目があるか → name → keywords の順）。
 * 送られた項目だけを返す（送られなかった項目は、返す data に含めない）
 */
export function validateTagPatch(body: unknown): Result<TagPatch> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { ok: false, error: "リクエストの形が正しくありません" };
  }

  const allowedKeys = ["name", "keywords"];
  const otherKeys = Object.keys(body).filter((k) => !allowedKeys.includes(k));
  if (otherKeys.length > 0) {
    return {
      ok: false,
      error: `変更できない項目が含まれています：${otherKeys.join(", ")}`,
    };
  }

  const fields = body as Record<string, unknown>;
  if (!("name" in fields) && !("keywords" in fields)) {
    return { ok: false, error: "変更する項目がありません" };
  }

  const data: TagPatch = {};
  if ("name" in fields) {
    const name = typeof fields.name === "string" ? fields.name.trim() : "";
    if (name === "") {
      return { ok: false, error: "名前は必須です" };
    }
    data.name = name;
  }
  if ("keywords" in fields) {
    const keywords = normalizeKeywords(fields.keywords);
    if (keywords === null) return KEYWORDS_ERROR;
    data.keywords = keywords;
  }
  return { ok: true, data };
}

const KEYWORDS_ERROR = {
  ok: false,
  error: "keywords は文字列の配列で指定してください",
} as const;

/**
 * キーワードの配列を整える。前後の空白を除き、空を捨て、まったく同じものは1つにする（順番は最初に出てきた順）。
 * 文字列の配列でなければ null
 */
function normalizeKeywords(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  if (!value.every((v) => typeof v === "string")) return null;
  const keywords = value.map((v: string) => v.trim()).filter((v) => v !== "");
  return [...new Set(keywords)];
}

/** キーワードの配列を、DB に入れる文字列（改行でつないだもの）にする */
export function keywordsToText(keywords: string[]): string {
  return keywords.join("\n");
}

/**
 * 技術タグの名前が、tags のどれかと同じか。英字の大文字・小文字は区別しない（検索と同じ foldAsciiCase で比べる）。
 * 全角・半角は別の名前として扱う。excludeId のタグとは比べない（自分の名前の大文字・小文字だけを変える編集を通すため）
 */
export function hasSameTagName(
  tags: { id: number; name: string }[],
  name: string,
  excludeId?: number,
): boolean {
  const folded = foldAsciiCase(name);
  return tags.some(
    (tag) => tag.id !== excludeId && foldAsciiCase(tag.name) === folded,
  );
}

/** DB の文字列を、キーワードの配列に戻す。空文字なら空の配列 */
export function keywordsFromText(text: string): string[] {
  return text.split("\n").filter((keyword) => keyword !== "");
}

/** プロジェクトと人（とタグ）で共通のチェック。形 → 知らないキー → name の順に調べる。 */
function validateNameAndKeys(
  body: unknown,
  allowedKeys: string[],
): Result<{ name: string; fields: Record<string, unknown> }> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { ok: false, error: "リクエストの形が正しくありません" };
  }

  const otherKeys = Object.keys(body).filter((k) => !allowedKeys.includes(k));
  if (otherKeys.length > 0) {
    return {
      ok: false,
      error: `受け付けない項目が含まれています：${otherKeys.join(", ")}`,
    };
  }

  const fields = body as Record<string, unknown>;
  const name = typeof fields.name === "string" ? fields.name.trim() : "";
  if (name === "") {
    return { ok: false, error: "名前は必須です" };
  }
  return { ok: true, data: { name, fields } };
}
