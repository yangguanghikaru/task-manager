import { after, connection } from "next/server";
import { withAuth } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";
import { isPrismaErrorCode } from "@/lib/prisma-errors";
import { parseIdParam } from "@/lib/id";
import { Prisma } from "@/generated/prisma/client";
import { removeAttachmentFiles } from "@/lib/attachment-storage";
import { TASK_TAGS_SELECT } from "@/lib/task-tags-select";
import { syncTaskSafely } from "@/lib/google-calendar-writer";
import {
  checkTaskUpdate,
  resolveCompletedAt,
  resolveReported,
  validateTaskUpdateInput,
} from "@/lib/task-validation";

// 修正元タスクと、このタスクの修正は、S3 で出す項目だけ返す
const TASK_LINK_SELECT = { id: true, title: true, status: true } as const;

// GET と PATCH が返す形。GET /api/tasks の1件に、fixOf（修正元）と fixes（このタスクの修正。新しい順）と、
// tags（技術タグ。id の順）を足したもの
const TASK_DETAIL_INCLUDE = {
  project: true,
  assignee: true,
  requester: true,
  fixOf: { select: TASK_LINK_SELECT },
  fixes: {
    select: TASK_LINK_SELECT,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  },
  tags: TASK_TAGS_SELECT,
} satisfies Prisma.TaskInclude;

const INVALID_ID = { error: "id は正の整数で指定してください" };
const TASK_NOT_FOUND = { error: "指定されたタスクが存在しません" };

// タスクを1件取得する（完了したタスクも返す）
export const GET = withAuth(async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  // リクエストのたびに実行する（ADR-017）
  await connection();

  const id = parseIdParam((await params).id);
  if (id === null) {
    return Response.json(INVALID_ID, { status: 400 });
  }

  const task = await prisma.task.findUnique({
    where: { id },
    include: TASK_DETAIL_INCLUDE,
  });
  if (task === null) {
    return Response.json(TASK_NOT_FOUND, { status: 404 });
  }

  return Response.json(task);
});

// タスクの更新。送った項目だけ変える（省略した項目は変えない）
export const PATCH = withAuth(async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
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

  // --- 形のチェック（DB を見ない） ---
  const input = validateTaskUpdateInput(body);
  if (!input.ok) {
    return Response.json({ error: input.error }, { status: 400 });
  }
  const patch = input.data;

  const current = await prisma.task.findUnique({ where: { id } });
  if (current === null) {
    return Response.json(TASK_NOT_FOUND, { status: 404 });
  }

  // --- 送った項目の存在（登録と同じ文） ---
  // 変更後のプロジェクトは、終了しているかの判定にも使うので、送っていなくても取得する
  const nextProject = await prisma.project.findUnique({
    where: { id: patch.projectId ?? current.projectId },
    select: { status: true },
  });
  if (nextProject === null) {
    return Response.json(
      { error: "指定されたプロジェクトが存在しません" },
      { status: 400 },
    );
  }

  if (patch.assigneeId !== undefined) {
    const assignee = await prisma.person.findUnique({
      where: { id: patch.assigneeId },
    });
    if (assignee === null) {
      return Response.json(
        { error: "指定された担当者が存在しません" },
        { status: 400 },
      );
    }
  }

  if (patch.requesterId !== undefined && patch.requesterId !== null) {
    const requester = await prisma.person.findUnique({
      where: { id: patch.requesterId },
    });
    if (requester === null) {
      return Response.json(
        { error: "指定された依頼者が存在しません" },
        { status: 400 },
      );
    }
  }

  // --- 変更後の修正元のプロジェクト ---
  // 送ったならその修正元、送っていなければ今の修正元。どちらもないか、見つからなければ null
  const nextFixOfId =
    patch.fixOfId !== undefined ? patch.fixOfId : current.fixOfId;
  const fixOf =
    nextFixOfId === null
      ? null
      : await prisma.task.findUnique({
          where: { id: nextFixOfId },
          select: { projectId: true },
        });

  // --- 自分（isMe の人）の取得（確認日の判定で使う） ---
  const me = await prisma.person.findFirst({ where: { isMe: true } });
  if (me === null) {
    return Response.json(
      { error: "自分（isMe）の人が登録されていません" },
      { status: 500 },
    );
  }

  // --- DB の今の値と合わせた判定 ---
  const error = checkTaskUpdate({
    taskId: id,
    current,
    patch,
    meId: me.id,
    nextProjectFinished: nextProject.status === "FINISHED",
    fixOfProjectId: fixOf?.projectId ?? null,
  });
  if (error !== null) {
    return Response.json({ error }, { status: 400 });
  }

  // --- 更新 ---
  const task = await prisma.task.update({
    where: { id },
    data: {
      ...patch,
      completedAt: resolveCompletedAt(
        current,
        patch.status ?? current.status,
        new Date(),
      ),
      // 報告済みは、完了のままのときだけ残し、ほかは未報告にする（API から直接は変えられない）
      reported: resolveReported(current, patch.status ?? current.status),
    },
    include: TASK_DETAIL_INCLUDE,
  });

  // 応答を返したあとで、このタスクを Google カレンダーへ同期する（ADR-028。失敗しても更新は成功のまま）
  after(() => syncTaskSafely(id));
  return Response.json(task);
});

// タスクの削除。対応記録とその添付は一緒に消え、このタスクを修正元にしていたタスクは修正元が空になる
// （どれもスキーマの onDelete で決まる。Cascade・SetNull）。添付のファイルは、このあとで消す
export const DELETE = withAuth(async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const id = parseIdParam((await params).id);
  if (id === null) {
    return Response.json(INVALID_ID, { status: 400 });
  }

  // 先に探さず、消してみて、なければ 404（P2025）にする（対応記録の削除と同じ）。
  // ファイルを消すために、消す前の記録の添付の path を受け取る
  let paths: string[];
  try {
    const task = await prisma.task.delete({
      where: { id },
      include: {
        records: { select: { attachments: { select: { path: true } } } },
      },
    });
    paths = task.records.flatMap((r) => r.attachments.map((a) => a.path));
  } catch (e) {
    if (isPrismaErrorCode(e, "P2025")) {
      return Response.json(TASK_NOT_FOUND, { status: 404 });
    }
    throw e;
  }

  // DB から消したあとで、ファイルを消す。消せなかったときは、ログに出すだけ（ADR-022）
  await removeAttachmentFiles(paths);

  // 応答を返したあとで、このタスクの予定を Google カレンダーから消す（ADR-028。失敗しても削除は成功のまま）
  after(() => syncTaskSafely(id));
  return new Response(null, { status: 204 });
});
