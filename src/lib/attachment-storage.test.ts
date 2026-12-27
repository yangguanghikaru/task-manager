import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  readAttachmentFile,
  removeAttachmentFiles,
  saveAttachmentFile,
} from "@/lib/attachment-storage";

// 本物の Vercel Blob にはつながない
const blob = vi.hoisted(() => ({ put: vi.fn(), get: vi.fn(), del: vi.fn() }));
vi.mock("@vercel/blob", () => blob);

const BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x00, 0xff]);

describe("Vercel Blob に保存するとき", () => {
  beforeEach(() => {
    vi.stubEnv("BLOB_STORE_ID", "store_dummy");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetAllMocks();
  });

  it("B1 保存：名前と中身を、private で渡す", async () => {
    await saveAttachmentFile("a.png", BYTES);

    expect(blob.put).toHaveBeenCalledTimes(1);
    const [name, body, options] = blob.put.mock.calls[0];
    expect(name).toBe("a.png");
    expect(new Uint8Array(body)).toEqual(BYTES);
    expect(options).toEqual({ access: "private" });
  });

  it("B2 読み取り：中身と同じバイトを返す", async () => {
    blob.get.mockResolvedValue({
      statusCode: 200,
      stream: new Response(BYTES).body,
    });

    expect(await readAttachmentFile("a.png")).toEqual(BYTES);
    expect(blob.get).toHaveBeenCalledWith("a.png", { access: "private" });
  });

  it("B3 読み取り：なければ null", async () => {
    blob.get.mockResolvedValue(null);

    expect(await readAttachmentFile("a.png")).toBeNull();
  });

  it("B4 削除：1つ目が失敗しても、2つ目も消し、例外にならない", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    blob.del.mockRejectedValueOnce(new Error("削除の失敗"));

    await expect(
      removeAttachmentFiles(["a.png", "b.png"]),
    ).resolves.toBeUndefined();
    expect(blob.del.mock.calls).toEqual([["a.png"], ["b.png"]]);
  });

  it("B5 保存の失敗：例外がそのまま出る", async () => {
    const error = new Error("保存の失敗");
    blob.put.mockRejectedValue(error);

    await expect(saveAttachmentFile("a.png", BYTES)).rejects.toBe(error);
  });
});
