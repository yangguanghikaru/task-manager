import { withAuth } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";
import { TASK_TAGS_SELECT } from "@/lib/task-tags-select";
import { validateTagIdInput } from "@/lib/task-tags";
import { parseIdParam } from "@/lib/id";

type Params = { params: Promise<{ id: string }> };

// タスクに技術タグを1つ付ける（ADR-024）。もう付いていても 200（同じ結果）。
// 成功したら、そのタスクのタグの一覧（{ id, name }[]、id の順）を返す
export const POST = withAuth(async function POST(
  request: Request,
  { params }: Params,
) {
  const id = parseIdParam((await params).id);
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

  const input = validateTagIdInput(body);
  if (!input.ok) {
    return Response.json({ error: input.error }, { status: 400 });
  }
  const tagId = input.data;

  // connect の例外では、タスクとタグのどちらがないか分からないので、先に両方を探す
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
    // 送った中身の誤りなので 400（タスクの登録で、ないプロジェクトを 400 にしているのと同じ）
    return Response.json(
      { error: "指定されたタグが存在しません" },
      { status: 400 },
    );
  }

  // connect は、もう付いていても例外にならない（同じ結果になる）
  const updated = await prisma.task.update({
    where: { id },
    data: { tags: { connect: { id: tagId } } },
    select: { tags: TASK_TAGS_SELECT },
  });
  return Response.json(updated.tags);
});
