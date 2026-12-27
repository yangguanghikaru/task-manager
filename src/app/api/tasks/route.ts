import { after, connection } from "next/server";
import { withAuth } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";
import { TaskStatus } from "@/generated/prisma/client";
import { TASK_TAGS_SELECT } from "@/lib/task-tags-select";
import { syncTaskSafely } from "@/lib/google-calendar-writer";
import {
  checkFixOf,
  isFollowUpDateAllowed,
  isValidDelegatedTaskDates,
  parseIncludeFinished,
  validateTaskCreateInput,
} from "@/lib/task-validation";

export const GET = withAuth(async function GET(request: Request) {
  // リクエストのたびに実行する（build 時に結果を作って保存させない）。
  // この GET は request の URL を読むので、これがなくても今は事前描画（prerender）されないが、
  // その処理に頼らずに保証するため、明示する（ADR-017）
  await connection();

  const includeFinished = parseIncludeFinished(
    new URL(request.url).searchParams.get("includeFinished"),
  );
  if (includeFinished === null) {
    return Response.json(
      { error: "includeFinished は true か false で指定してください" },
      { status: 400 },
    );
  }

  const tasks = await prisma.task.findMany({
    where: includeFinished ? {} : { status: { not: TaskStatus.FINISHED } },
    orderBy: [
      { dueDate: { sort: "asc", nulls: "last" } },
      { createdAt: "desc" },
    ],
    // tags：S2 の技術タグの絞り込みと詳細パネルに使う（{ id, name }[]、id の順）
    include: {
      project: true,
      assignee: true,
      requester: true,
      tags: TASK_TAGS_SELECT,
    },
  });

  return Response.json(tasks);
});

export const POST = withAuth(async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "JSON の形式が不正です" }, { status: 400 });
  }

  // --- 形のチェック（DB を見ない）。全部終わってから、DB で存在を確かめる ---
  const input = validateTaskCreateInput(body);
  if (!input.ok) {
    return Response.json({ error: input.error }, { status: 400 });
  }
  const {
    title,
    projectId,
    assigneeId: specifiedAssigneeId, // null のときは、あとで自分（isMe の人）を入れる
    requesterId,
    kind,
    fixOfId,
    requestedDate,
    dueDate,
    followUpDate,
    sourceUrl,
  } = input.data;

  // --- プロジェクトが存在するか ---
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (project === null) {
    return Response.json(
      { error: "指定されたプロジェクトが存在しません" },
      { status: 400 },
    );
  }
  // 登録するタスクはいつも未着手なので、終了したプロジェクトには登録できない
  // （終了したプロジェクトに、完了以外のタスクを置かない。PATCH の checkTaskUpdate と同じ規則）
  if (project.status === "FINISHED") {
    return Response.json(
      { error: "終了したプロジェクトには、タスクを登録できません" },
      { status: 400 },
    );
  }

  // --- 担当者が存在するか（指定したときだけ） ---
  if (specifiedAssigneeId !== null) {
    const assignee = await prisma.person.findUnique({
      where: { id: specifiedAssigneeId },
    });
    if (assignee === null) {
      return Response.json(
        { error: "指定された担当者が存在しません" },
        { status: 400 },
      );
    }
  }

  // --- 依頼者が存在するか（指定したときだけ） ---
  if (requesterId !== null) {
    const requester = await prisma.person.findUnique({
      where: { id: requesterId },
    });
    if (requester === null) {
      return Response.json(
        { error: "指定された依頼者が存在しません" },
        { status: 400 },
      );
    }
  }

  // --- 修正元タスク（指定したときだけ） ---
  if (fixOfId !== null) {
    // 種類 → 存在 → プロジェクトの順に調べる（完了したタスクも指定できる）
    const fixOf = await prisma.task.findUnique({
      where: { id: fixOfId },
      select: { projectId: true },
    });
    const fixOfError = checkFixOf({
      kind,
      projectId,
      fixOfProjectId: fixOf?.projectId ?? null,
    });
    if (fixOfError !== null) {
      return Response.json({ error: fixOfError }, { status: 400 });
    }
  }

  // --- 自分（isMe の人）の取得 ---
  // 項目ごとのチェックが終わってから、1回だけ取得する。
  // 担当者の初期値と、確認日・他人に振ったタスクの判定で使う
  const me = await prisma.person.findFirst({ where: { isMe: true } });
  if (me === null) {
    return Response.json(
      { error: "自分（isMe）の人が登録されていません" },
      { status: 500 },
    );
  }
  const assigneeId = specifiedAssigneeId ?? me.id;

  // --- 自分のタスクの確認日 ---
  if (!isFollowUpDateAllowed({ assigneeId, meId: me.id, followUpDate })) {
    return Response.json(
      { error: "担当者が自分のタスクには、確認日を入力できません" },
      { status: 400 },
    );
  }

  // --- 他人に振ったタスクの日付 ---
  if (
    !isValidDelegatedTaskDates({
      assigneeId,
      meId: me.id,
      dueDate,
      followUpDate,
    })
  ) {
    return Response.json(
      {
        error:
          "担当者が自分以外のときは、確認日か期日のどちらかを入力してください",
      },
      { status: 400 },
    );
  }

  // --- 作成 ---
  const task = await prisma.task.create({
    data: {
      title,
      projectId,
      assigneeId,
      requesterId,
      kind,
      fixOfId,
      requestedDate,
      dueDate,
      followUpDate,
      sourceUrl,
    },
    include: { project: true, assignee: true, requester: true },
  });

  // 応答を返したあとで、このタスクを Google カレンダーへ同期する（ADR-028。失敗しても登録は成功のまま）
  after(() => syncTaskSafely(task.id));
  return Response.json(task, { status: 201 });
});
