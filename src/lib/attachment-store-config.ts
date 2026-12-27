// 添付ファイルの保存先を、環境変数から決める（ADR-029）。保存先にはつながない

export type AttachmentStore = "blob" | "local";

/**
 * - Vercel Blob の設定（ストアの ID か鍵）がある：blob。どちらも、ストアをつなぐと Vercel が入れる
 * - ないのに Vercel の上で動いている：例外。関数の手元に書いたファイルは消えるので、黙って local にしない
 * - それ以外（自分の PC）：local（uploads/）
 */
export function resolveAttachmentStore(
  env: Record<string, string | undefined>,
): AttachmentStore {
  if (env.BLOB_STORE_ID || env.BLOB_READ_WRITE_TOKEN) return "blob";
  if (env.VERCEL) {
    throw new Error("添付の保存先（Vercel Blob）が設定されていません");
  }
  return "local";
}
