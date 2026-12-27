import { connection } from "next/server";
import { withAuth } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";
import { isPrismaErrorCode } from "@/lib/prisma-errors";
import { parseIdParam } from "@/lib/id";
import {
  readAttachmentFile,
  removeAttachmentFiles,
} from "@/lib/attachment-storage";
import { inlineContentDisposition } from "@/lib/content-disposition";

type Params = { params: Promise<{ id: string }> };

const INVALID_ID = { error: "id は正の整数で指定してください" };
const ATTACHMENT_NOT_FOUND = { error: "指定された添付が存在しません" };

// 添付ファイルの中身を返す（ブラウザで開く。保存もできる）
export const GET = withAuth(async function GET(
  _request: Request,
  { params }: Params,
) {
  // リクエストのたびに実行する（ADR-017）
  await connection();

  const id = parseIdParam((await params).id);
  if (id === null) {
    return Response.json(INVALID_ID, { status: 400 });
  }

  const attachment = await prisma.attachment.findUnique({
    where: { id },
    select: { fileName: true, mimeType: true, path: true },
  });
  if (attachment === null) {
    return Response.json(ATTACHMENT_NOT_FOUND, { status: 404 });
  }

  const bytes = await readAttachmentFile(attachment.path);
  if (bytes === null) {
    return Response.json(
      { error: "添付ファイルが見つかりません" },
      { status: 404 },
    );
  }

  // ヘッダーには ASCII しか書けないので、filename は「<id>.<拡張子>」にし、
  // 元の名前（日本語のこともある）は filename* に UTF-8 で書く（対応するブラウザは、こちらを使う）。
  // 拡張子は、保存した名前（UUID＋判定した拡張子。ADR-022）から取る
  const extension = attachment.path.split(".").pop();
  const disposition = inlineContentDisposition(
    `${id}.${extension}`,
    attachment.fileName,
  );

  return new Response(bytes, {
    headers: {
      "Content-Type": attachment.mimeType,
      "Content-Disposition": disposition,
      // Content-Type のとおりに扱わせる（中身から種類を推測させない）
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
});

// 添付を1件消す。DB から消したあとで、ファイルを消す（ADR-022）。
// ファイルを消せなかったときは、ログに出すだけで 204 を返す（残ったファイルは、あとで片づける）
export const DELETE = withAuth(async function DELETE(
  _request: Request,
  { params }: Params,
) {
  const id = parseIdParam((await params).id);
  if (id === null) {
    return Response.json(INVALID_ID, { status: 400 });
  }

  // 先に探さず、消してみて、なければ 404（P2025）にする（対応記録の削除と同じ）
  let attachment: { path: string };
  try {
    attachment = await prisma.attachment.delete({
      where: { id },
      select: { path: true },
    });
  } catch (e) {
    if (isPrismaErrorCode(e, "P2025")) {
      return Response.json(ATTACHMENT_NOT_FOUND, { status: 404 });
    }
    throw e;
  }

  await removeAttachmentFiles([attachment.path]);
  return new Response(null, { status: 204 });
});
