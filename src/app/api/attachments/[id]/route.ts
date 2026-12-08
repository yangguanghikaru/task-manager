import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { parseTaskId } from "@/lib/task-validation";
import { readAttachmentFile } from "@/lib/attachment-storage";
import { inlineContentDisposition } from "@/lib/content-disposition";

type Params = { params: Promise<{ id: string }> };

// 添付ファイルの中身を返す（ブラウザで開く。保存もできる）
export async function GET(_request: Request, { params }: Params) {
  // リクエストのたびに実行する（ADR-017）
  await connection();

  const id = parseTaskId((await params).id);
  if (id === null) {
    return Response.json(
      { error: "id は正の整数で指定してください" },
      { status: 400 },
    );
  }

  const attachment = await prisma.attachment.findUnique({
    where: { id },
    select: { fileName: true, mimeType: true, path: true },
  });
  if (attachment === null) {
    return Response.json(
      { error: "指定された添付が存在しません" },
      { status: 404 },
    );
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
}
