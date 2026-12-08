import { describe, expect, it } from "vitest";
import { inlineContentDisposition } from "@/lib/content-disposition";

// filename* の部分（"filename*=" の後ろ）を取り出す
function extendedPart(header: string): string | undefined {
  return header.match(/filename\*=(.*)$/)?.[1];
}

describe("inlineContentDisposition", () => {
  it("D1 英数字だけ（全体の形も確かめる）", () => {
    const header = inlineContentDisposition("13.png", "check.png");
    expect(header).toBe(
      `inline; filename="13.png"; filename*=UTF-8''check.png`,
    );
    expect(extendedPart(header)).toBe("UTF-8''check.png");
  });

  it.each([
    {
      note: "D2 日本語",
      fileName: "エラー画面.png",
      expected: "UTF-8''%E3%82%A8%E3%83%A9%E3%83%BC%E7%94%BB%E9%9D%A2.png",
    },
    {
      note: "D3 空白とかっこ",
      fileName: "screenshot (1).png",
      expected: "UTF-8''screenshot%20%281%29.png",
    },
    {
      note: "D4 ' と *",
      fileName: "it's*.pdf",
      expected: "UTF-8''it%27s%2A.pdf",
    },
    {
      note: 'D5 ダブルクォート（"）',
      fileName: 'a"b.png',
      expected: "UTF-8''a%22b.png",
    },
  ])("$note", ({ fileName, expected }) => {
    expect(extendedPart(inlineContentDisposition("13.png", fileName))).toBe(
      expected,
    );
  });
});
