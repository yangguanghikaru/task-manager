// 添付ファイルの保存と削除。ファイルを扱うのは、このファイルだけにする（ADR-012・ADR-022）。
// 保存する名前（UUID＋拡張子）は、呼ぶ側が決める。ここでは、フォルダの中の名前としてだけ使う
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

// リポジトリの直下の uploads/（ADR-022）。開発サーバーは、リポジトリの直下で動く
const UPLOADS_DIR = path.join(process.cwd(), "uploads");

/** 添付ファイルを1つ書く。uploads/ がなければ作る */
export async function saveAttachmentFile(
  name: string,
  bytes: Uint8Array,
): Promise<void> {
  await mkdir(UPLOADS_DIR, { recursive: true });
  await writeFile(path.join(UPLOADS_DIR, name), bytes);
}

/**
 * 添付ファイルを消す。もうないファイルは無視する。
 * 消せなかったときは、ログに出すだけで、例外は投げない（ADR-022。残ったファイルは、あとで片づける）
 */
export async function removeAttachmentFiles(names: string[]): Promise<void> {
  for (const name of names) {
    try {
      await unlink(path.join(UPLOADS_DIR, name));
    } catch (e) {
      if (e instanceof Error && "code" in e && e.code === "ENOENT") continue;
      console.error(`添付ファイルを消せませんでした：${name}`, e);
    }
  }
}
