import { connection } from "next/server";
import { withAuth } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";
import { isPrismaErrorCode } from "@/lib/prisma-errors";
import { parseIdParam } from "@/lib/id";
import { validateRecordInput } from "@/lib/record-validation";
import { RECORD_INCLUDE } from "@/lib/attachment-select";

type Params = { params: Promise<{ id: string }> };

const INVALID_ID = { error: "id は正の整数で指定してください" };
const TASK_NOT_FOUND = { error: "指定されたタスクが存在しません" };

// タスクの対応記録の一覧（新しい順）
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

  const task = await prisma.task.findUnique({
    where: { id },
    select: { id: true },
  });
  if (task === null) {
    return Response.json(TASK_NOT_FOUND, { status: 404 });
  }

  const records = await prisma.record.findMany({
    where: { taskId: id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: RECORD_INCLUDE,
  });
  return Response.json(records);
});

// 対応記録の追加（完了したタスクにも追加できる）
export const POST = withAuth(async function POST(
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

  const task = await prisma.task.findUnique({
    where: { id },
    select: { id: true },
  });
  if (task === null) {
    return Response.json(TASK_NOT_FOUND, { status: 404 });
  }

  // 上で確かめてから作るまでに、タスクが消されることがある。そのときは外部キー違反（P2003）になるので、404 にする
  try {
    const record = await prisma.record.create({
      data: { taskId: id, body: input.data.body },
      // 作ったばかりなので attachments は空の配列。返す形を一覧とそろえる
      include: RECORD_INCLUDE,
    });
    return Response.json(record, { status: 201 });
  } catch (e) {
    if (isPrismaErrorCode(e, "P2003")) {
      return Response.json(TASK_NOT_FOUND, { status: 404 });
    }
    throw e;
  }
});
