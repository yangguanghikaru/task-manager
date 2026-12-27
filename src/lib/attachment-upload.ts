import {
  isAttachmentTooLarge,
  MAX_ATTACHMENT_COUNT,
  TOO_MANY_ATTACHMENTS_ERROR,
  tooLargeError,
} from "./attachment-validation";
import type { RequestResult } from "./request";

export type UploadOutcome = {
  recordGone: boolean; // 記録がもうない（404）。true なら、残りは送っていない
  errors: string[]; // 失敗したファイルごとに1行。選んだ順
};

/**
 * 選んだファイルを、選んだ順に1つずつ送る（ADR-029。Vercel の関数が1回に受け取れる本文が 4.5MB までのため）。
 * - 途中で失敗しても、残りを続けて送る。送れた分はそのまま残る
 * - 数が多すぎるときは、1つも送らない（1つずつ送るので、API の側では合計の数が分からない）
 * - 大きすぎるファイルは送らない（公開版では API に届く前に断られ、理由の文が返らない）
 * 1ファイルを送る処理は send で受け取る。onProgress には、送るファイルの中の何番目か（1 から）と、その数を渡す
 */
export async function uploadAttachments<
  F extends { name: string; size: number },
  A,
>(
  files: F[],
  {
    send,
    onAdded,
    onProgress,
  }: {
    send: (file: F) => Promise<RequestResult<A[]>>;
    onAdded: (attachments: A[]) => void;
    onProgress: (current: number, total: number) => void;
  },
): Promise<UploadOutcome> {
  if (files.length > MAX_ATTACHMENT_COUNT) {
    return { recordGone: false, errors: [TOO_MANY_ATTACHMENTS_ERROR] };
  }

  const total = files.filter((f) => !isAttachmentTooLarge(f.size)).length;
  const errors: string[] = [];
  let current = 0;
  for (const file of files) {
    if (isAttachmentTooLarge(file.size)) {
      errors.push(tooLargeError(file.name));
      continue;
    }
    current += 1;
    onProgress(current, total);
    const result = await send(file);
    if (result.ok) {
      if (result.data !== null) onAdded(result.data);
    } else if (result.status === 404) {
      return { recordGone: true, errors };
    } else {
      errors.push(withFileName(file.name, result.error));
    }
  }
  return { recordGone: false, errors };
}

// どのファイルの失敗か分かるように、名前をつける。API の文にもう名前があれば、重ねない
function withFileName(name: string, error: string): string {
  const prefix = `${name}：`;
  return error.startsWith(prefix) ? error : prefix + error;
}
