import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { ProjectStatus } from "@/generated/prisma/client";

export async function GET(request: Request) {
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
}
