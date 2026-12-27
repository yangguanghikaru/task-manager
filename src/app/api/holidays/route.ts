import { connection } from "next/server";
import { withAuth } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";

// 取り込んだ祝日（ADR-025）と、最後に取り込んだ日時を返す。S1 の振り分けと、S6 の「祝日」タブで使う
export const GET = withAuth(async function GET() {
  // リクエストのたびに実行する（build 時に結果を作って保存させない。ADR-017）
  await connection();

  const [holidays, latest] = await Promise.all([
    prisma.holiday.findMany({
      select: { date: true, name: true },
      orderBy: { date: "asc" },
    }),
    prisma.holiday.aggregate({ _max: { importedAt: true } }),
  ]);

  // 0件なら _max は null。Date は Response.json で ISO 形式の文字列になる
  return Response.json({
    holidays,
    lastImportedAt: latest._max.importedAt,
  });
});
