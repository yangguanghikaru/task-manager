import { connection } from "next/server";
import { withAuth } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";
import { buildSearchResults, parseSearchQuery } from "@/lib/search";
import { TASK_TAGS_SELECT } from "@/lib/task-tags-select";

// 検索（F10、S4）。タイトルと対応記録の本文を部分一致で探す（ADR-009）。DB には書き込まない
export const GET = withAuth(async function GET(request: Request) {
  // リクエストのたびに実行する（ADR-017）
  await connection();

  const terms = parseSearchQuery(
    new URL(request.url).searchParams.get("q") ?? "",
  );
  if (terms.length === 0) {
    return Response.json({ error: "q が不正です" }, { status: 400 });
  }

  // DB では、語ごとに「タイトルか、どれかの記録の本文」に含むもので候補を絞る（語どうしは AND）。
  // LIKE は % と _ を文字そのものとして扱わないので、確かめ直しと並びは buildSearchResults に任せる（ADR-009 の追記）
  const candidates = await prisma.task.findMany({
    where: {
      AND: terms.map((term) => ({
        OR: [
          { title: { contains: term } },
          { records: { some: { body: { contains: term } } } },
        ],
      })),
    },
    select: {
      id: true,
      title: true,
      status: true,
      createdAt: true,
      project: { select: { name: true } },
      records: { select: { id: true, body: true, createdAt: true } },
      tags: TASK_TAGS_SELECT, // S4 のタグの絞り込みと表示に使う
    },
  });

  return Response.json(buildSearchResults(candidates, terms));
});
