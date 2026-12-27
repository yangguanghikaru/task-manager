import { describe, expect, it } from "vitest";
import { resolveDbConfig } from "@/lib/db-config";

const TURSO_URL = "libsql://example.turso.io";

// 例外の文を取り出す。例外にならなければ、テストを落とす
function errorMessage(env: Record<string, string | undefined>): string {
  try {
    resolveDbConfig(env);
  } catch (e) {
    if (e instanceof Error) return e.message;
    throw e;
  }
  throw new Error("例外になりませんでした");
}

describe("resolveDbConfig", () => {
  it("D1: ローカルのファイルは、URL をそのまま返し、鍵は undefined", () => {
    expect(resolveDbConfig({ DATABASE_URL: "file:./dev.db" })).toEqual({
      url: "file:./dev.db",
      authToken: undefined,
    });
  });

  it("D2: Turso は、URL と鍵をそのまま返す", () => {
    expect(
      resolveDbConfig({
        DATABASE_URL: TURSO_URL,
        DATABASE_AUTH_TOKEN: "dummy",
      }),
    ).toEqual({ url: TURSO_URL, authToken: "dummy" });
  });

  it("D3: URL がない・空なら、例外", () => {
    expect(errorMessage({})).toBe("DATABASE_URL がありません");
    expect(errorMessage({ DATABASE_URL: "" })).toBe(
      "DATABASE_URL がありません",
    );
  });

  it("D4: Turso なのに鍵がない・空なら、例外。文に URL を入れない", () => {
    const missing = errorMessage({ DATABASE_URL: TURSO_URL });
    const empty = errorMessage({
      DATABASE_URL: TURSO_URL,
      DATABASE_AUTH_TOKEN: "",
    });
    for (const message of [missing, empty]) {
      expect(message).toBe("DATABASE_AUTH_TOKEN がありません");
      expect(message).not.toContain(TURSO_URL);
    }
  });

  it("D5: ローカルで鍵が空なら、鍵は undefined", () => {
    expect(
      resolveDbConfig({
        DATABASE_URL: "file:./dev.db",
        DATABASE_AUTH_TOKEN: "",
      }).authToken,
    ).toBeUndefined();
  });
});
