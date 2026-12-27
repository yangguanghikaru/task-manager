import { withAuth } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";
import { isPrismaErrorCode } from "@/lib/prisma-errors";
import { parseIdParam } from "@/lib/id";
import { validateAttachments } from "@/lib/attachment-validation";
import {
  removeAttachmentFiles,
  saveAttachmentFile,
} from "@/lib/attachment-storage";
import { ATTACHMENT_SELECT } from "@/lib/attachment-select";

type Params = { params: Promise<{ id: string }> };

const INVALID_ID = { error: "id は正の整数で指定してください" };
const RECORD_NOT_FOUND = { error: "指定された対応記録が存在しません" };

// 対応記録への添付（multipart/form-data の files に、1〜10 ファイル）。
// 全部を確かめてから保存し、1つでもだめなら何も保存しない（ADR-022）
export const POST = withAuth(async function POST(
  request: Request,
  { params }: Params,
) {
  const id = parseIdParam((await params).id);
  if (id === null) {
    return Response.json(INVALID_ID, { status: 400 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json(
      { error: "フォームの形式が不正です" },
      { status: 400 },
    );
  }

  const entries = formData.getAll("files");
  const files = entries.filter((entry) => entry instanceof File);
  if (files.length !== entries.length) {
    return Response.json(
      { error: "files にはファイルを指定してください" },
      { status: 400 },
    );
  }

  // 種類は、名前やブラウザが送る type ではなく、中身の先頭のバイトで判定する（ADR-022）
  const inputs = await Promise.all(
    files.map(async (file) => ({
      name: file.name,
      bytes: new Uint8Array(await file.arrayBuffer()),
    })),
  );
  const checked = validateAttachments(inputs);
  if (!checked.ok) {
    return Response.json({ error: checked.errors.join("\n") }, { status: 400 });
  }

  const record = await prisma.record.findUnique({
    where: { id },
    select: { id: true },
  });
  if (record === null) {
    return Response.json(RECORD_NOT_FOUND, { status: 404 });
  }

  // 保存する名前は UUID＋判定した拡張子（ADR-022）。元のファイル名は DB にだけ持つ
  const names = checked.files.map(
    (file) => `${crypto.randomUUID()}.${file.extension}`,
  );

  // 書き込みの途中で失敗したら、それまでに書いたファイルを消してから投げる（500）。
  // 書きかけのファイルも残さないように、書く前に written に入れる（もうないファイルは消すときに無視する）
  const written: string[] = [];
  try {
    for (const [i, name] of names.entries()) {
      written.push(name);
      await saveAttachmentFile(name, inputs[i].bytes);
    }
  } catch (e) {
    await removeAttachmentFiles(written);
    throw e;
  }

  // DB には全部まとめて作る（どれか失敗したら全部なし）。失敗したら、書いたファイルを全部消す。
  // 上で確かめてから作るまでに、記録が消されることがある。そのときは外部キー違反（P2003）なので、404 にする
  try {
    const attachments = await prisma.$transaction(
      checked.files.map((file, i) =>
        prisma.attachment.create({
          data: {
            recordId: id,
            fileName: file.name,
            mimeType: file.mimeType,
            path: names[i],
            size: file.size,
          },
          // 記録の中の添付と同じ項目に、recordId を足す（今までの返事のまま）
          select: { ...ATTACHMENT_SELECT, recordId: true },
        }),
      ),
    );
    // $transaction に配列で渡すと、結果は渡した順（選んだ順）で返る
    return Response.json(attachments, { status: 201 });
  } catch (e) {
    await removeAttachmentFiles(names);
    if (isPrismaErrorCode(e, "P2003")) {
      return Response.json(RECORD_NOT_FOUND, { status: 404 });
    }
    throw e;
  }
});
