import { describe, expect, it } from "vitest";
import { formatFileSize } from "@/lib/file-size";

describe("formatFileSize", () => {
  it.each([
    { note: "S1 0", bytes: 0, expected: "0 B" },
    { note: "S2 1024 未満", bytes: 1023, expected: "1023 B" },
    { note: "S3 1024 ちょうど", bytes: 1024, expected: "1.0 KB" },
    { note: "S4 KB の小数", bytes: 1536, expected: "1.5 KB" },
    { note: "S5 1MB ちょうど", bytes: 1048576, expected: "1.0 MB" },
    { note: "S6 10MB", bytes: 10485760, expected: "10.0 MB" },
    // KB で小数1桁に丸めると "1024.0 KB" になるので、MB で出す
    { note: "S7 1MB の1バイト手前", bytes: 1048575, expected: "1.0 MB" },
  ])("$note", ({ bytes, expected }) => {
    expect(formatFileSize(bytes)).toBe(expected);
  });
});
