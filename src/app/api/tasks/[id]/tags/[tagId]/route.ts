import { withAuth } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";
import { TASK_TAGS_SELECT } from "@/lib/task-tags-select";
import { parseIdParam } from "@/lib/id";

type Params = { params: Promise<{ id: string; tagId: string }> };

// タスクから技術タグを1つ外す（ADR-024）。付いていなくても 200。
// 成功したら、そのタスクのタグの一覧（{ id, name }[]、id の順）を返す
export const DELETE = withAuth(async function DELETE(
  _request: Request,
  { params }: Params,
) {
  const { id: idParam, tagId: tagIdParam } = await params;
  const id = parseIdParam(idParam);
  if (id === null) {
    return Response.json(
      { error: "id は正の整数で指定してください" },
      { status: 400 },
    );
  }
  const tagId = parseIdParam(tagIdParam);
  if (tagId === null) {
    return Response.json(
      { error: "tagId は正の整数で指定してください" },
      { status: 400 },
    );
  }

  // disconnect の例外では、タスクとタグのどちらがないか分からないので、先に両方を探す
  const task = await prisma.task.findUnique({
    where: { id },
    select: { id: true },
  });
  if (task === null) {
    return Response.json(
      { error: "指定されたタスクが存在しません" },
      { status: 404 },
    );
  }
  const tag = await prisma.tag.findUnique({
    where: { id: tagId },
    select: { id: true },
  });
  if (tag === null) {
    // URL で指したものがないので 404
    return Response.json(
      { error: "指定されたタグが存在しません" },
      { status: 404 },
    );
  }

  // disconnect は、付いていなくても例外にならない（同じ結果になる）
  const updated = await prisma.task.update({
    where: { id },
    data: { tags: { disconnect: { id: tagId } } },
    select: { tags: TASK_TAGS_SELECT },
  });
  return Response.json(updated.tags);
});
