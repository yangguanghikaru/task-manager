import { prisma } from "@/lib/prisma";
import { TaskKind } from "@/generated/prisma/client";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "JSON の形式が不正です" }, { status: 400 });
  }
  const data = body as Record<string, unknown>;

  // --- title のチェック ---
  const title = typeof data.title === "string" ? data.title.trim() : "";
  if (title === "") {
    return Response.json({ error: "title は必須です" }, { status: 400 });
  }

  // --- projectId のチェック ---
  const projectId = data.projectId;
  if (typeof projectId !== "number" || !Number.isInteger(projectId)) {
    return Response.json(
      { error: "projectId は整数で指定してください" },
      { status: 400 },
    );
  }
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (project === null) {
    return Response.json(
      { error: "指定されたプロジェクトが存在しません" },
      { status: 400 },
    );
  }

  // --- 担当者の初期値（isMe の人） ---
  const me = await prisma.person.findFirst({ where: { isMe: true } });
  if (me === null) {
    return Response.json(
      { error: "自分（isMe）の人が登録されていません" },
      { status: 500 },
    );
  }

  // --- 作成 ---
  const task = await prisma.task.create({
    data: {
      title,
      projectId,
      assigneeId: me.id,
      kind: TaskKind.NEW,
    },
    include: { project: true, assignee: true },
  });

  return Response.json(task, { status: 201 });
}
