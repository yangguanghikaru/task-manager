import { connection } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  // リクエストのたびに実行する（build 時に結果を作って保存させない）。
  // この GET は request を使わず、better-sqlite3 は同期で結果を返すため、
  // これがないと build 時の事前描画（prerender）で結果が固定されてしまう
  await connection();

  const people = await prisma.person.findMany({
    orderBy: { name: "asc" },
  });

  return Response.json(people);
}
