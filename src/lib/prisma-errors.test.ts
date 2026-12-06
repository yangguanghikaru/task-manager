import { describe, expect, it } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { isPrismaErrorCode } from "@/lib/prisma-errors";

// Prisma が投げる「既知のエラー」を、コードを指定して作る
const knownError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError("test", {
    code,
    clientVersion: Prisma.prismaVersion.client,
  });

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
});
