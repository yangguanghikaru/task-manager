import { connection } from "next/server";
import { withAuth } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";
import {
  isProjectInReport,
  reportSince,
  selectReportTasks,
} from "@/lib/progress-report";

// 進捗報告（S5）のデータ（ADR-023）。プロジェクトごとに、報告の対象のタスクを返す。DB には書き込まない
export const GET = withAuth(async function GET() {
  // リクエストのたびに実行する（ADR-017）
  await connection();

  // 「今」は1回だけ作り、返事の generatedAt と「いつから」の計算の両方に使う（ずれないように）
  const now = new Date();

  // タスクは、対象になりうるもの（完了で未報告か、完了以外）だけを読む。
  // どれを報告するか（記録がいつ書かれたかなど）の判定は、selectReportTasks に任せる
  const projects = await prisma.project.findMany({
    select: {
      id: true,
      name: true,
      status: true,
      category: true,
      lastReportedAt: true,
      tasks: {
        where: {
          OR: [
            { status: "FINISHED", reported: false },
            { status: { not: "FINISHED" } },
          ],
        },
        select: {
          id: true,
          title: true,
          status: true,
          reported: true,
          records: { select: { body: true, createdAt: true } },
        },
      },
    },
    orderBy: { name: "asc" },
  });

  const reports = projects
    .map((project) => {
      const since = reportSince(project.lastReportedAt, now);
      return {
        id: project.id,
        name: project.name,
        status: project.status,
        category: project.category,
        lastReportedAt: project.lastReportedAt,
        since,
        tasks: selectReportTasks(project.tasks, since),
      };
    })
    // どのプロジェクトを出すかの判定は、isProjectInReport に任せる
    .filter((p) => isProjectInReport(p.status, p.tasks.length, p.category));

  // 日時（Date）は、Response.json で ISO の文字列になる
  return Response.json({ generatedAt: now.toISOString(), projects: reports });
});
