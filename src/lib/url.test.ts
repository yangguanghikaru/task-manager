import { describe, expect, it } from "vitest";
import { isHttpUrl } from "@/lib/url";

describe("isHttpUrl", () => {
  it.each([
    { note: "U1 https", url: "https://example.com/a", expected: true },
    { note: "U2 http", url: "http://example.com", expected: true },
    { note: "U3 大文字", url: "HTTPS://EXAMPLE.COM", expected: true },
    { note: "U4 javascript:", url: "javascript:alert(1)", expected: false },
    { note: "U5 ftp", url: "ftp://example.com", expected: false },
    { note: "U6 スキームなし", url: "example.com", expected: false },
    { note: "U7 先頭に空白", url: " https://example.com", expected: false },
  ])("$note", ({ url, expected }) => {
    expect(isHttpUrl(url)).toBe(expected);
  });
});
