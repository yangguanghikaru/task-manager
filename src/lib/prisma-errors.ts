import { Prisma } from "@/generated/prisma/client";

/**
 * Prisma が投げた「既知のエラー」で、エラーコードが code と一致するか。route.ts の catch で使う。
 * よく使うコード（Prisma 7 で確認）：
 * - P2025：update・delete で、対象のレコードがない
 * - P2003：外部キー違反（参照先のレコードがない）
 * - P2002：一意制約の違反（同じ名前など）
 */
export function isPrismaErrorCode(e: unknown, code: string): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === code;
}
