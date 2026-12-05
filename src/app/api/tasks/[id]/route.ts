import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  parseTaskId,
  resolveCompletedAt,
  validateTaskPatch,
} from "@/lib/task-validation";

// タスクを1件取得する（完了したタスクも返す）。形は GET /api/tasks の1件と同じ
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
    include: { project: true, assignee: true, requester: true },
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
