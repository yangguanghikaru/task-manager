// 対応記録の入力チェックのうち、DB を使わずに判定できるもの（Prisma を import しない）。
// タスクが存在するかは、DB を見ないと分からないので、ここでは扱わない

export type RecordInput = { body: string };

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

const ALLOWED_KEYS = ["body"];

/**
 * 対応記録を追加・編集するリクエストの中身を調べる。形 → 知らないキー → body の順に調べ、
 * 正しくないときは、最初に見つかった問題のエラー文を返す。
 * taskId は URL から取るので受け付けない。
 * 本文は送られた文字のまま返す（trim しない。Markdown の先頭の字下げに意味があるため）。
 */
export function validateRecordInput(body: unknown): Result<RecordInput> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { ok: false, error: "リクエストの形が正しくありません" };
  }

  const otherKeys = Object.keys(body).filter((k) => !ALLOWED_KEYS.includes(k));
  if (otherKeys.length > 0) {
    return {
      ok: false,
      error: `受け付けない項目が含まれています：${otherKeys.join(", ")}`,
    };
  }

  const text = "body" in body ? body.body : undefined;
  if (text === undefined) {
    return { ok: false, error: "body は必須です" };
  }
  if (typeof text !== "string") {
    return { ok: false, error: "body は文字列で指定してください" };
  }
  // 空、または空白と改行だけの本文は、入力なしとして扱う（判定にだけ trim を使う）
  if (text.trim() === "") {
    return { ok: false, error: "body は必須です" };
  }
  return { ok: true, data: { body: text } };
}
