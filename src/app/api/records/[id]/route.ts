import { withAuth } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";
import { isPrismaErrorCode } from "@/lib/prisma-errors";
import { parseIdParam } from "@/lib/id";
import { validateRecordInput } from "@/lib/record-validation";
import { RECORD_INCLUDE } from "@/lib/attachment-select";
import { removeAttachmentFiles } from "@/lib/attachment-storage";

type Params = { params: Promise<{ id: string }> };

const INVALID_ID = { error: "id は正の整数で指定してください" };
const RECORD_NOT_FOUND = { error: "指定された対応記録が存在しません" };

// 記録がないことは、先に探さずに、update・delete の例外（P2025）で判定する。
// 探してから更新・削除するまでの間に、記録が消されることがあるため

// 対応記録の本文の編集（taskId と createdAt は変えない）
export const PATCH = withAuth(async function PATCH(
  request: Request,
  { params }: Params,
) {
  const id = parseIdParam((await params).id);
  if (id === null) {
    return Response.json(INVALID_ID, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "JSON の形式が不正です" }, { status: 400 });
  }

  const input = validateRecordInput(body);
  if (!input.ok) {
    return Response.json({ error: input.error }, { status: 400 });
  }

  try {
    const record = await prisma.record.update({
      where: { id },
      data: { body: input.data.body, editedAt: new Date() },
      // 画面は返事で記録を置き換えるので、添付の一覧もつける（つけないと、画面から添付が消える）
      include: RECORD_INCLUDE,
    });
    return Response.json(record);
  } catch (e) {
    if (isPrismaErrorCode(e, "P2025")) {
      return Response.json(RECORD_NOT_FOUND, { status: 404 });
    }
    throw e;
  }
});

// 対応記録の削除。添付も一緒に消える（DB は Cascade、ファイルはこのあとで消す）
export const DELETE = withAuth(async function DELETE(
  _request: Request,
  { params }: Params,
) {
  const id = parseIdParam((await params).id);
  if (id === null) {
    return Response.json(INVALID_ID, { status: 400 });
  }

  // 添付は DB の Cascade で一緒に消える。ファイルを消すために、消す前の path を受け取る
  let paths: string[];
  try {
    const record = await prisma.record.delete({
      where: { id },
      include: { attachments: { select: { path: true } } },
    });
    paths = record.attachments.map((a) => a.path);
  } catch (e) {
    if (isPrismaErrorCode(e, "P2025")) {
      return Response.json(RECORD_NOT_FOUND, { status: 404 });
    }
    throw e;
  }

  // DB から消したあとで、ファイルを消す。消せなかったときは、ログに出すだけ（ADR-022）
  await removeAttachmentFiles(paths);
  return new Response(null, { status: 204 });
});
