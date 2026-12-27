import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// すべての API が withAuth で包まれているかを、ファイルの文字を読んで確かめる（ADR-029）。
// 新しい route.ts で包み忘れると、ここで落ちる

const API_DIR = "src/app/api";

// 包まないファイル。ログインする前に使うものだけを、道を完全に書いて並べる
const UNWRAPPED = [
  "src/app/api/auth/callback/route.ts",
  "src/app/api/auth/login/route.ts",
];

// 許す export：「export const メソッド名 = withAuth(」か、型だけ
const ALLOWED_EXPORT =
  /^export (const (GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS) = withAuth\(|type |interface )/;

const routeFiles = readdirSync(API_DIR, { recursive: true, encoding: "utf8" })
  .filter((file) => path.basename(file) === "route.ts")
  .map((file) => path.posix.join(API_DIR, file.replaceAll("\\", "/")));

describe("API の包み忘れ", () => {
  it("包まないファイルの一覧が、実際にある", () => {
    for (const file of UNWRAPPED) expect(existsSync(file), file).toBe(true);
  });

  it.each(routeFiles.filter((file) => !UNWRAPPED.includes(file)))(
    "%s は、全部 withAuth で包んでいる",
    (file) => {
      const exports = readFileSync(file, "utf8")
        .split(/\r?\n/)
        .filter((line) => /^\s*export\b/.test(line));
      expect(exports.length).toBeGreaterThan(0);
      expect(exports.filter((line) => !ALLOWED_EXPORT.test(line))).toEqual([]);
    },
  );
});
