import { prisma } from "@/lib/prisma";
import { validateProjectPatch } from "@/lib/master-validation";
import { parseTaskId } from "@/lib/task-validation";

// プロジェクトの更新（今は status だけ）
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

  const patch = validateProjectPatch(body);
  if (!patch.ok) {
    return Response.json({ error: patch.error }, { status: 400 });
  }

  const current = await prisma.project.findUnique({ where: { id } });
  if (current === null) {
    return Response.json(
      { error: "指定されたプロジェクトが存在しません" },
      { status: 404 },
    );
  }

  // 未完了のタスクが残っているプロジェクトは、終了にできない
  if (patch.status === "FINISHED") {
    const unfinished = await prisma.task.count({
      where: { projectId: id, status: { not: "FINISHED" } },
    });
    if (unfinished > 0) {
      return Response.json(
        {
          error: `未完了のタスクが ${unfinished} 件あるため、終了にできません`,
        },
        { status: 409 },
      );
    }
  }

  const project = await prisma.project.update({
    where: { id },
    data: { status: patch.status },
  });

  return Response.json(project);
}
