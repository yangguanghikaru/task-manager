import { connection } from "next/server";
import { withAuth } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";
import { selectRelatedTasks } from "@/lib/related-tasks";
import { TASK_TAGS_SELECT } from "@/lib/task-tags-select";
import { parseIdParam } from "@/lib/id";

// 「同じ技術タグのタスク」（S3）。そのタスクと1つ以上同じタグを持つほかのタスクを、最大5件返す。
// 完了したタスクと、終了したプロジェクトのタスクも含める。選び方と並べ方は selectRelatedTasks に任せる
export const GET = withAuth(async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  // リクエストのたびに実行する（ADR-017）
  await connection();

  const id = parseIdParam((await params).id);
  if (id === null) {
    return Response.json(
      { error: "id は正の整数で指定してください" },
      { status: 400 },
    );
  }

  const task = await prisma.task.findUnique({
    where: { id },
    select: { id: true, tags: TASK_TAGS_SELECT },
  });
  if (task === null) {
    return Response.json(
      { error: "指定されたタスクが存在しません" },
      { status: 404 },
    );
  }
  if (task.tags.length === 0) {
    return Response.json([]);
  }

  // 候補：同じタグを1つ以上持つ、ほかのタスク
  const candidates = await prisma.task.findMany({
    where: {
      id: { not: id },
      tags: { some: { id: { in: task.tags.map((t) => t.id) } } },
    },
    select: {
      id: true,
      title: true,
      status: true,
      createdAt: true,
      project: { select: { name: true } },
      tags: TASK_TAGS_SELECT,
      records: { select: { createdAt: true } },
    },
  });

  return Response.json(selectRelatedTasks(task, candidates));
});
