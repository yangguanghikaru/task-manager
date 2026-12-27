import { describe, expect, it } from "vitest";
import { resolveAttachmentStore } from "@/lib/attachment-store-config";

describe("resolveAttachmentStore", () => {
  it("S1 何もなければ local", () => {
    expect(resolveAttachmentStore({})).toBe("local");
  });

  it("S2 BLOB_STORE_ID だけで blob", () => {
    expect(resolveAttachmentStore({ BLOB_STORE_ID: "store_dummy" })).toBe(
      "blob",
    );
  });

  it("S3 BLOB_READ_WRITE_TOKEN だけで blob", () => {
    expect(resolveAttachmentStore({ BLOB_READ_WRITE_TOKEN: "dummy" })).toBe(
      "blob",
    );
  });

  it("S4 Vercel の上で、Blob の設定がなければ例外", () => {
    expect(() => resolveAttachmentStore({ VERCEL: "1" })).toThrow(
      "添付の保存先（Vercel Blob）が設定されていません",
    );
  });

  it("S5 Vercel の上で、BLOB_STORE_ID があれば blob", () => {
    expect(
      resolveAttachmentStore({ VERCEL: "1", BLOB_STORE_ID: "store_dummy" }),
    ).toBe("blob");
  });

  it("S6 BLOB_STORE_ID が空文字なら local", () => {
    expect(resolveAttachmentStore({ BLOB_STORE_ID: "" })).toBe("local");
  });
});
