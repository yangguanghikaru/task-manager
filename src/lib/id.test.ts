import { describe, expect, it } from "vitest";
import { parseIdParam } from "@/lib/id";

describe("parseIdParam", () => {
  it.each([
    { no: 5, note: "正の整数", param: "12", expected: 12 },
    { no: 6, note: "0", param: "0", expected: null },
    { no: 7, note: "先頭が0の数字", param: "01", expected: null },
    { no: 8, note: "数字でない", param: "abc", expected: null },
    { no: 9, note: "小数", param: "1.5", expected: null },
    { no: 10, note: "空の値", param: "", expected: null },
    {
      no: 24,
      note: "正確に表せる最大の整数",
      param: "9007199254740991",
      expected: 9007199254740991,
    },
    {
      no: 25,
      note: "正確に表せる最大の整数 + 1",
      param: "9007199254740992",
      expected: null,
    },
    {
      no: 26,
      note: "64ビットの整数に収まらない",
      param: "99999999999999999999",
      expected: null,
    },
  ])("#$no $note（$param）→ $expected", ({ param, expected }) => {
    expect(parseIdParam(param)).toBe(expected);
  });
});
