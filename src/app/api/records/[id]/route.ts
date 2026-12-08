import { prisma } from "@/lib/prisma";
import { isPrismaErrorCode } from "@/lib/prisma-errors";
import { parseTaskId } from "@/lib/task-validation";
import { validateRecordInput } from "@/lib/record-validation";
import { RECORD_INCLUDE } from "@/lib/attachment-select";

type Params = { params: Promise<{ id: string }> };

const INVALID_ID = { error: "id は正の整数で指定してください" };
const RECORD_NOT_FOUND = { error: "指定された対応記録が存在しません" };

// 記録がないことは、先に探さずに、update・delete の例外（P2025）で判定する。
// 探してから更新・削除するまでの間に、記録が消されることがあるため

// 対応記録の本文の編集（taskId と createdAt は変えない）
export async function PATCH(request: Request, { params }: Params) {
  const id = parseTaskId((await params).id);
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
}

// 対応記録の削除
export async function DELETE(_request: Request, { params }: Params) {
  const id = parseTaskId((await params).id);
  if (id === null) {
    return Response.json(INVALID_ID, { status: 400 });
  }

  try {
    await prisma.record.delete({ where: { id } });
    return new Response(null, { status: 204 });
  } catch (e) {
    if (isPrismaErrorCode(e, "P2025")) {
      return Response.json(RECORD_NOT_FOUND, { status: 404 });
    }
    throw e;
  }
}
