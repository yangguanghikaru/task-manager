import { prisma } from "@/lib/prisma";
import { ProjectStatus } from "@/generated/prisma/client";

export async function GET(request: Request) {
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
