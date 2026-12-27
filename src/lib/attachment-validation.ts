// 添付ファイルのチェックのうち、中身のバイトだけで判定できるもの（Prisma と node:fs を import しない）。
// 記録が存在するか、ファイルを書けるかは、DB やファイルを見ないと分からないので、ここでは扱わない

// 1ファイルの上限。Vercel の関数が1回に受け取れる本文が 4.5MB までなので、それに収まる大きさにする（ADR-029）
export const MAX_ATTACHMENT_SIZE = 4 * 1024 * 1024;
export const MAX_ATTACHMENT_COUNT = 10; // 1回に添付できる数（ADR-022）

// 画面（送る前）と API の両方で同じ判定をするので、判定とエラー文をここにまとめる
export const TOO_MANY_ATTACHMENTS_ERROR = `一度に添付できるのは${MAX_ATTACHMENT_COUNT}ファイルまでです`;
export const isAttachmentTooLarge = (size: number) =>
  size > MAX_ATTACHMENT_SIZE;
export const tooLargeError = (name: string) => `${name}：1ファイル4MBまでです`;

export type AttachmentType = { mimeType: string; extension: string };

/**
 * 受け付ける種類と、その先頭のバイト（ADR-022）。null の位置は、どの値でもよい。
 * 出典：node_modules/next/dist/server/image-optimizer/detect-content-type.js
 * （JPEG：37〜43行目、PNG：44〜55行目、GIF：56〜63行目、WebP：64〜79行目、PDF：165〜173行目）。
 * Next.js の中の処理なので import はせず、バイトの並びだけをここに書く
 */
const SIGNATURES: { pattern: (number | null)[]; type: AttachmentType }[] = [
  {
    // "%PDF-"
    pattern: [0x25, 0x50, 0x44, 0x46, 0x2d],
    type: { mimeType: "application/pdf", extension: "pdf" },
  },
  {
    pattern: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    type: { mimeType: "image/png", extension: "png" },
  },
  {
    pattern: [0xff, 0xd8, 0xff],
    type: { mimeType: "image/jpeg", extension: "jpg" },
  },
  {
    // "GIF8"（GIF87a と GIF89a の共通の部分）
    pattern: [0x47, 0x49, 0x46, 0x38],
    type: { mimeType: "image/gif", extension: "gif" },
  },
  {
    // "RIFF" ＋ 4バイト（ファイルの大きさ。見ない）＋ "WEBP"
    pattern: [
      0x52,
      0x49,
      0x46,
      0x46,
      null,
      null,
      null,
      null,
      0x57,
      0x45,
      0x42,
      0x50,
    ],
    type: { mimeType: "image/webp", extension: "webp" },
  },
];

/**
 * ファイルの先頭のバイトから、種類と、保存する名前の拡張子を決める（ADR-022）。
 * 受け付けない種類（SVG・HTML など）と、長さが足りないときは null。
 * ファイル名やブラウザが送る type は見ない（送る側で自由に変えられるため）
 */
export function detectAttachmentType(bytes: Uint8Array): AttachmentType | null {
  for (const { pattern, type } of SIGNATURES) {
    if (
      bytes.length >= pattern.length &&
      pattern.every((b, i) => b === null || bytes[i] === b)
    ) {
      return type;
    }
  }
  return null;
}

export type AttachmentInput = { name: string; bytes: Uint8Array };
export type ValidAttachment = {
  name: string;
  size: number;
  mimeType: string;
  extension: string;
};

type AttachmentsResult =
  { ok: true; files: ValidAttachment[] } | { ok: false; errors: string[] };

/**
 * まとめて添付するファイルを、全部調べる（ADR-022。1つでもだめなら、何も保存しない）。
 * - 0件と、MAX_ATTACHMENT_COUNT を超えるときは、そのエラーだけを返す（中身は見ない）
 * - それ以外は1件ずつ、空 → 大きさ → 種類の順に調べ、最初に当てはまる1つをそのファイルのエラーにする。
 *   エラーは選んだ順に並べる
 * ファイル名は、エラー文に出すだけで、判定には使わない
 */
export function validateAttachments(
  files: AttachmentInput[],
): AttachmentsResult {
  if (files.length === 0) {
    return { ok: false, errors: ["ファイルを選んでください"] };
  }
  if (files.length > MAX_ATTACHMENT_COUNT) {
    return {
      ok: false,
      errors: [TOO_MANY_ATTACHMENTS_ERROR],
    };
  }

  const errors: string[] = [];
  const valid: ValidAttachment[] = [];
  for (const { name, bytes } of files) {
    if (bytes.length === 0) {
      errors.push(`${name}：空のファイルは添付できません`);
      continue;
    }
    if (isAttachmentTooLarge(bytes.length)) {
      errors.push(tooLargeError(name));
      continue;
    }
    const type = detectAttachmentType(bytes);
    if (type === null) {
      errors.push(`${name}：PDF・PNG・JPEG・GIF・WebP だけ添付できます`);
      continue;
    }
    valid.push({ name, size: bytes.length, ...type });
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, files: valid };
}
