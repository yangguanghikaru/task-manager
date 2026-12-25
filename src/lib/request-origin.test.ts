import { describe, expect, it } from "vitest";
import { isAllowedRequestOrigin } from "@/lib/request-origin";

const HOST = "localhost:3000";
const EVIL = "https://evil.example";

describe("isAllowedRequestOrigin", () => {
  it.each([
    { note: "O1 GET", method: "GET", origin: EVIL, expected: true },
    {
      note: "O2 Origin のヘッダーなし",
      method: "POST",
      origin: null,
      expected: true,
    },
    {
      note: "O3 同じサイト",
      method: "POST",
      origin: "http://localhost:3000",
      expected: true,
    },
    { note: "O4 ほかのサイト", method: "POST", origin: EVIL, expected: false },
    {
      note: 'O5 "null" という文字列',
      method: "POST",
      origin: "null",
      expected: false,
    },
    {
      note: "O6 ポートが違う",
      method: "POST",
      origin: "http://localhost:5173",
      expected: false,
    },
    {
      note: "O7 localhost で始まる別のホスト",
      method: "POST",
      origin: "http://localhost.evil.example:3000",
      expected: false,
    },
    { note: "O8 PATCH", method: "PATCH", origin: EVIL, expected: false },
    { note: "O9 DELETE", method: "DELETE", origin: EVIL, expected: false },
  ])("$note", ({ method, origin, expected }) => {
    expect(isAllowedRequestOrigin(method, origin, HOST)).toBe(expected);
  });
});
