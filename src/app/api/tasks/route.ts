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

  // --- 担当者 ---
  let assigneeId: number;

  if (data.assigneeId === undefined) {
    // 指定なし：自分（isMe の人）を使う
    const me = await prisma.person.findFirst({ where: { isMe: true } });
    if (me === null) {
      return Response.json(
        { error: "自分（isMe）の人が登録されていません" },
        { status: 500 },
      );
    }
    assigneeId = me.id;
  } else {
    // 指定あり：整数か確認 → 存在するか確認
    const raw = data.assigneeId;
    if (typeof raw !== "number" || !Number.isInteger(raw)) {
      return Response.json(
        { error: "assigneeId は整数で指定してください" },
        { status: 400 },
      );
    }
    const assignee = await prisma.person.findUnique({ where: { id: raw } });
    if (assignee === null) {
      return Response.json(
        { error: "指定された担当者が存在しません" },
        { status: 400 },
      );
    }
    assigneeId = assignee.id;
  }

  // --- 依頼者（任意） ---
  let requesterId: number | null = null;

  if (data.requesterId !== undefined && data.requesterId !== null) {
    // 整数か確認 → その人が存在するか確認 → requesterId に入れる
    const raw = data.requesterId;
    if (typeof raw !== "number" || !Number.isInteger(raw)) {
      return Response.json(
        { error: "requesterId は整数で指定してください" },
        { status: 400 },
      );
    }
    const requester = await prisma.person.findUnique({ where: { id: raw } });
    if (requester === null) {
      return Response.json(
        { error: "指定された依頼者が存在しません" },
        { status: 400 },
      );
    }
    requesterId = requester.id;
  }

  // --- 種類 ---
  let kind: TaskKind = TaskKind.NEW;

  if (data.kind !== undefined) {
    const raw = data.kind;
    if (
      typeof raw !== "string" ||
      !Object.values(TaskKind).includes(raw as TaskKind)
    ) {
      return Response.json(
        { error: "kind は NEW / FIX / RESEARCH のどれかで指定してください" },
        { status: 400 },
      );
    }
    kind = raw as TaskKind;
  }

  // --- 作成 ---
  const task = await prisma.task.create({
    data: {
      title,
      projectId,
      assigneeId,
      requesterId,
      kind,
    },
    include: { project: true, assignee: true, requester: true },
  });

  return Response.json(task, { status: 201 });
}
