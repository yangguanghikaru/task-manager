// 添付ファイルの保存・読み取り・削除。ファイルを扱うのは、このファイルだけにする（ADR-012・ADR-022）。
// 保存先は、ローカルでは uploads/、公開版では Vercel Blob の非公開のストア（ADR-029）。
// 読み込んだときではなく、呼ばれたときに決める（設定がなくても、build は通るようにするため）。
// 保存する名前（UUID＋拡張子）は、呼ぶ側が決める。ここでは、保存先の中の名前としてだけ使う
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, get, put } from "@vercel/blob";
import { resolveAttachmentStore } from "./attachment-store-config";

// リポジトリの直下の uploads/（ADR-022）。開発サーバーは、リポジトリの直下で動く
const UPLOADS_DIR = path.join(process.cwd(), "uploads");

// Blob の鍵は渡さない。SDK が環境変数などから読む（公開版では、Vercel が短い期限の鍵を用意する）
const BLOB_OPTIONS = { access: "private" } as const;

const usesBlob = () => resolveAttachmentStore(process.env) === "blob";

/** 添付ファイルを1つ書く。uploads/ がなければ作る */
export async function saveAttachmentFile(
  name: string,
  bytes: Uint8Array,
): Promise<void> {
  if (usesBlob()) {
    // put は Uint8Array をそのまま受け取らないので、Buffer にする
    await put(name, Buffer.from(bytes), BLOB_OPTIONS);
    return;
  }
  await mkdir(UPLOADS_DIR, { recursive: true });
  await writeFile(path.join(UPLOADS_DIR, name), bytes);
}

/**
 * 添付ファイルを読む。ファイルがなければ null を返す（呼ぶ側で 404 にする）。
 * それ以外の失敗は、そのまま投げる（500）
 */
export async function readAttachmentFile(
  name: string,
): Promise<Uint8Array<ArrayBuffer> | null> {
  if (usesBlob()) return readFromBlob(name);
  try {
    return await readFile(path.join(UPLOADS_DIR, name));
  } catch (e) {
    if (e instanceof Error && "code" in e && e.code === "ENOENT") return null;
    throw e;
  }
}

async function readFromBlob(
  name: string,
): Promise<Uint8Array<ArrayBuffer> | null> {
  const result = await get(name, BLOB_OPTIONS);
  if (result === null) return null;
  // 304（変わっていない）は、ifNoneMatch を渡したときだけの返事なので、ここでは起きない
  if (result.stream === null) {
    throw new Error("添付ファイルの中身が返りませんでした");
  }
  return new Uint8Array(await new Response(result.stream).arrayBuffer());
}

/**
 * 添付ファイルを消す。もうないファイルは無視する。
 * 消せなかったときは、ログに出すだけで、例外は投げない（ADR-022。残ったファイルは、あとで片づける）
 */
export async function removeAttachmentFiles(names: string[]): Promise<void> {
  for (const name of names) {
    try {
      // 保存先を決めるところも try の中に置く（設定がないときの例外も、外に投げないため）
      if (usesBlob()) await del(name);
      else await unlink(path.join(UPLOADS_DIR, name));
    } catch (e) {
      if (e instanceof Error && "code" in e && e.code === "ENOENT") continue;
      console.error(`添付ファイルを消せませんでした：${name}`, e);
    }
  }
}
