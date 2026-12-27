import { connection } from "next/server";
import { withAuth } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";
import { ProjectStatus } from "@/generated/prisma/client";
import { validateProjectInput } from "@/lib/master-validation";
import { isPrismaErrorCode } from "@/lib/prisma-errors";

export const GET = withAuth(async function GET(request: Request) {
  // リクエストのたびに実行する（build 時に結果を作って保存させない）。
  // この GET は request の URL を読むので、これがなくても今は事前描画（prerender）されないが、
  // その処理に頼らずに保証するため、明示する（ADR-017）
  await connection();

  const status = new URL(request.url).searchParams.get("status");

  if (
    status !== null &&
    !Object.values(ProjectStatus).includes(status as ProjectStatus)
  ) {
    return Response.json({ error: "status が不正です" }, { status: 400 });
  }

  const projects = await prisma.project.findMany({
    where: status ? { status: status as ProjectStatus } : {},
    orderBy: { name: "asc" },
  });

  return Response.json(projects);
});

export const POST = withAuth(async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "JSON の形式が不正です" }, { status: 400 });
  }

  const input = validateProjectInput(body);
  if (!input.ok) {
    return Response.json({ error: input.error }, { status: 400 });
  }

  try {
    const project = await prisma.project.create({ data: input.data });
    return Response.json(project, { status: 201 });
  } catch (e) {
    // 名前の重複は、先に探さずに、DB の一意制約の違反（P2002）で判定する。
    // 探してから作成するまでの間に、同じ名前が入ることがあるため
    if (isPrismaErrorCode(e, "P2002")) {
      return Response.json(
        { error: "同じ名前のプロジェクトがすでにあります" },
        { status: 409 },
      );
    }
    throw e;
  }
});
