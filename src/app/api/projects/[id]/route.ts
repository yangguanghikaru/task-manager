import { connection } from "next/server";
import { withAuth } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";
import { validateProjectPatch } from "@/lib/master-validation";
import { parseIdParam } from "@/lib/id";

const ID_ERROR = "id は正の整数で指定してください";
const NOT_FOUND_ERROR = "指定されたプロジェクトが存在しません";

// プロジェクトを1件取得する（S7）。返すのはプロジェクトの全部の項目
export const GET = withAuth(async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  // リクエストのたびに実行する（ADR-017）
  await connection();

  const id = parseIdParam((await params).id);
  if (id === null) {
    return Response.json({ error: ID_ERROR }, { status: 400 });
  }

  const project = await prisma.project.findUnique({ where: { id } });
  if (project === null) {
    return Response.json({ error: NOT_FOUND_ERROR }, { status: 404 });
  }
  return Response.json(project);
});

// プロジェクトの更新（状態・顧客メモ・次回ミーティング日。名前・フェーズ・PL は変えない）
export const PATCH = withAuth(async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const id = parseIdParam((await params).id);
  if (id === null) {
    return Response.json({ error: ID_ERROR }, { status: 400 });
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
    return Response.json({ error: NOT_FOUND_ERROR }, { status: 404 });
  }

  // 未完了のタスクが残っているプロジェクトは、終了にできない（status を FINISHED にするときだけ調べる）
  if (patch.data.status === "FINISHED") {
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
    // 送った項目だけを変える（memo・nextMeetingDate は、入力チェックのあとそのまま保存する）
    data: patch.data,
  });

  return Response.json(project);
});
