import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  parseTaskId,
  resolveCompletedAt,
  validateTaskPatch,
} from "@/lib/task-validation";

// 修正元タスクと、このタスクの修正は、S3 で出す項目だけ返す
const TASK_LINK_SELECT = { id: true, title: true, status: true } as const;

// タスクを1件取得する（完了したタスクも返す）。
// 形は GET /api/tasks の1件に、fixOf（修正元）と fixes（このタスクの修正。新しい順）を足したもの
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  // リクエストのたびに実行する（ADR-017）
  await connection();

  const id = parseTaskId((await params).id);
  if (id === null) {
    return Response.json(
      { error: "id は正の整数で指定してください" },
      { status: 400 },
    );
  }

  const task = await prisma.task.findUnique({
    where: { id },
    include: {
      project: true,
      assignee: true,
      requester: true,
      fixOf: { select: TASK_LINK_SELECT },
      fixes: {
        select: TASK_LINK_SELECT,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      },
    },
  });
  if (task === null) {
    return Response.json(
      { error: "指定されたタスクが存在しません" },
      { status: 404 },
    );
  }

  return Response.json(task);
}

// タスクの更新（今は status だけ）
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const id = parseTaskId((await params).id);
  if (id === null) {
    return Response.json(
      { error: "id は正の整数で指定してください" },
      { status: 400 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "JSON の形式が不正です" }, { status: 400 });
  }

  const patch = validateTaskPatch(body);
  if (!patch.ok) {
    return Response.json({ error: patch.error }, { status: 400 });
  }

  const current = await prisma.task.findUnique({ where: { id } });
  if (current === null) {
    return Response.json(
      { error: "指定されたタスクが存在しません" },
      { status: 404 },
    );
  }

  const task = await prisma.task.update({
    where: { id },
    data: {
      status: patch.status,
      completedAt: resolveCompletedAt(current, patch.status, new Date()),
    },
    include: { project: true, assignee: true, requester: true },
  });

  return Response.json(task);
}
