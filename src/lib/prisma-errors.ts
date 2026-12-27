import { Prisma } from "@/generated/prisma/client";

// Turso では P2039（分類できない DB エラー）になるコードと、DB の元の文に入る言葉
const CONSTRAINT_TEXTS = new Map([
  ["P2002", "UNIQUE constraint failed"],
  ["P2003", "FOREIGN KEY constraint failed"],
]);

/**
 * Prisma が投げた「既知のエラー」で、エラーコードが code と一致するか。route.ts の catch で使う。
 * よく使うコード（Prisma 7 で確認）：
 * - P2025：update・delete で、対象のレコードがない
 * - P2003：外部キー違反（参照先のレコードがない）
 * - P2002：一意制約の違反（同じ名前など）
 *
 * Turso では、P2002・P2003 が P2039 になる。Prisma は SQLite のエラー番号で見分けるが、
 * @libsql/client が、Turso のエラーにその番号を入れないため。そのときだけ、DB の元の文で見分ける（ADR-029）
 */
export function isPrismaErrorCode(e: unknown, code: string): boolean {
  if (!(e instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (e.code === code) return true;
  if (e.code !== "P2039") return false;

  const text = CONSTRAINT_TEXTS.get(code);
  return text !== undefined && getOriginalMessage(e.meta).includes(text);
}

// meta.driverAdapterError.cause.originalMessage を読む。型が決まっていないので、形を確かめながらたどる。
// なければ空の文字列。e.message は、Prisma の説明やコードの一部が混ざるので使わない
function getOriginalMessage(meta: unknown): string {
  const cause = getProperty(getProperty(meta, "driverAdapterError"), "cause");
  const message = getProperty(cause, "originalMessage");
  return typeof message === "string" ? message : "";
}

function getProperty(value: unknown, key: string): unknown {
  if (typeof value !== "object" || value === null) return undefined;
  return (value as Record<string, unknown>)[key];
}
