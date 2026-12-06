// プロジェクトと人（マスタ）の入力チェックのうち、DB を使わずに判定できるもの（Prisma を import しない）。
// 同じ名前がすでにあるかは、DB を見ないと分からないので、ここでは扱わない

// ProjectPhase（schema.prisma）と同じ値
const PROJECT_PHASES = ["INITIAL_BUILD", "MAINTENANCE", "ENHANCEMENT"] as const;
export type ProjectPhaseValue = (typeof PROJECT_PHASES)[number];

// ProjectStatus（schema.prisma）と同じ値
const PROJECT_STATUSES = ["IN_PROGRESS", "FINISHED"] as const;
export type ProjectStatusValue = (typeof PROJECT_STATUSES)[number];

export type ProjectInput = {
  name: string;
  phase: ProjectPhaseValue;
  plName: string | null;
};
export type PersonInput = { name: string };

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

/**
 * プロジェクトを追加するリクエストの中身を調べる。
 * 正しくないときは、最初に見つかった問題のエラー文を返す。
 * status は受け付けない（追加するプロジェクトは、いつも進行中）。
 */
export function validateProjectInput(body: unknown): Result<ProjectInput> {
  const base = validateNameAndKeys(body, ["name", "phase", "plName"]);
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

  // 空白だけの plName は、入力なし（null）として扱う
  return { ok: true, data: { name, phase, plName: plName.trim() || null } };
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

/**
 * PATCH /api/projects/[id] のリクエストの中身を調べる。今は status だけを変えられる。
 * 正しくないときは、最初に見つかった問題のエラー文を返す（形 → 知らないキー → status の順）。
 * 未完了のタスクがあるかは、DB を見ないと分からないので、ここでは扱わない。
 */
export function validateProjectPatch(
  body: unknown,
): { ok: true; status: ProjectStatusValue } | { ok: false; error: string } {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { ok: false, error: "リクエストの形が正しくありません" };
  }

  const otherKeys = Object.keys(body).filter((key) => key !== "status");
  if (otherKeys.length > 0) {
    return {
      ok: false,
      error: `変更できない項目が含まれています：${otherKeys.join(", ")}`,
    };
  }

  if (!("status" in body)) {
    return { ok: false, error: "status は必須です" };
  }

  const status = PROJECT_STATUSES.find((s) => s === body.status);
  if (status === undefined) {
    return {
      ok: false,
      error: `status は ${PROJECT_STATUSES.join(" / ")} のどれかで指定してください`,
    };
  }
  return { ok: true, status };
}

/** プロジェクトと人で共通のチェック。形 → 知らないキー → name の順に調べる。 */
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
    return { ok: false, error: "name は必須です" };
  }
  return { ok: true, data: { name, fields } };
}
