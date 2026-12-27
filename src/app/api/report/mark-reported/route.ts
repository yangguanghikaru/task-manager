import { withAuth } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";
import {
  nextLastReportedAt,
  validateMarkReportedInput,
} from "@/lib/progress-report";

// 進捗報告を写したあとに呼ぶ（ADR-023）。報告したタスクを報告済みにし、プロジェクトの「最後に報告した日時」を進める
export const POST = withAuth(async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "JSON の形式が不正です" }, { status: 400 });
  }

  const input = validateMarkReportedInput(body, new Date());
  if (!input.ok) {
    return Response.json({ error: input.error }, { status: 400 });
  }
  const { projectId, taskIds, reportedAt } = input.data;

  // 読む・タスクを変える・プロジェクトを変えるを、1つのトランザクションで行う（途中で失敗したら、全部なかったことになる）。
  // プロジェクトがなければ null を返し、トランザクションの外で 404 にする
  const result = await prisma.$transaction(async (tx) => {
    const project = await tx.project.findUnique({
      where: { id: projectId },
      select: { lastReportedAt: true },
    });
    if (project === null) return null;

    // 報告済みにするのは、送られた id のうち、このプロジェクトの、完了で未報告のタスクだけ
    // （完了以外・別のプロジェクト・報告済みの id は、何もしない）
    const { count } = await tx.task.updateMany({
      where: {
        id: { in: taskIds },
        projectId,
        status: "FINISHED",
        reported: false,
      },
      data: { reported: true },
    });

    const updated = await tx.project.update({
      where: { id: projectId },
      data: {
        lastReportedAt: nextLastReportedAt(project.lastReportedAt, reportedAt),
      },
      select: { lastReportedAt: true },
    });
    return { lastReportedAt: updated.lastReportedAt, reportedCount: count };
  });

  if (result === null) {
    return Response.json(
      { error: "指定されたプロジェクトが存在しません" },
      { status: 404 },
    );
  }
  // lastReportedAt（Date）は、Response.json で ISO の文字列になる
  return Response.json(result);
});
