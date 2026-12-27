import { describe, expect, it } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { isPrismaErrorCode } from "@/lib/prisma-errors";

// Prisma が投げる「既知のエラー」を、コードを指定して作る
const knownError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError("test", {
    code,
    clientVersion: Prisma.prismaVersion.client,
  });

// DB の元の文（originalMessage）が入ったエラーを作る。meta の形は、本物の Turso で出たエラーと同じ
const dbError = (code: string, originalMessage: string) =>
  new Prisma.PrismaClientKnownRequestError("test", {
    code,
    clientVersion: Prisma.prismaVersion.client,
    meta: { driverAdapterError: { cause: { originalMessage } } },
  });

// 本物の Turso で出た文（2026-12-27 に記録。@libsql/client 0.17.4）
const TURSO_UNIQUE =
  "SQLITE_CONSTRAINT: SQLite error: UNIQUE constraint failed: Person.name";
const TURSO_FOREIGN_KEY =
  "SQLITE_CONSTRAINT: SQLite error: FOREIGN KEY constraint failed";

describe("isPrismaErrorCode", () => {
  it("E1 コードが一致する（P2025：更新・削除の対象がない）", () => {
    expect(isPrismaErrorCode(knownError("P2025"), "P2025")).toBe(true);
  });

  it("E2 コードが一致する（P2003：外部キー違反）", () => {
    expect(isPrismaErrorCode(knownError("P2003"), "P2003")).toBe(true);
  });

  it("E3 コードが違う", () => {
    expect(isPrismaErrorCode(knownError("P2002"), "P2003")).toBe(false);
  });

  it("E4 Prisma のエラーでなければ、code が同じでも false", () => {
    expect(isPrismaErrorCode({ code: "P2003" }, "P2003")).toBe(false);
    expect(isPrismaErrorCode(new Error("P2003"), "P2003")).toBe(false);
  });

  it("E5 null や文字列も false", () => {
    expect(isPrismaErrorCode(null, "P2003")).toBe(false);
    expect(isPrismaErrorCode("P2003", "P2003")).toBe(false);
  });

  it("E6 Turso の名前の重複（P2039）は、P2002 とみなす", () => {
    const e = dbError("P2039", TURSO_UNIQUE);
    expect(isPrismaErrorCode(e, "P2002")).toBe(true);
    expect(isPrismaErrorCode(e, "P2003")).toBe(false);
  });

  it("E7 Turso の外部キー違反（P2039）は、P2003 とみなす", () => {
    const e = dbError("P2039", TURSO_FOREIGN_KEY);
    expect(isPrismaErrorCode(e, "P2003")).toBe(true);
    expect(isPrismaErrorCode(e, "P2002")).toBe(false);
  });

  it("E8 ほかの DB エラー（P2039）は、どちらでもない", () => {
    const e = dbError("P2039", "SQLITE_ERROR: no such table: Tag");
    expect(isPrismaErrorCode(e, "P2002")).toBe(false);
    expect(isPrismaErrorCode(e, "P2003")).toBe(false);
  });

  it("E9 P2039 で元の文がなければ false（例外にならない）", () => {
    expect(isPrismaErrorCode(knownError("P2039"), "P2002")).toBe(false);
  });

  it("E10 P2039 以外では、元の文を見ない", () => {
    expect(isPrismaErrorCode(dbError("P2010", TURSO_UNIQUE), "P2002")).toBe(
      false,
    );
  });
});
