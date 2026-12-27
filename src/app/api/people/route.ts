import { connection } from "next/server";
import { withAuth } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";
import { validatePersonInput } from "@/lib/master-validation";
import { isPrismaErrorCode } from "@/lib/prisma-errors";

export const GET = withAuth(async function GET() {
  // リクエストのたびに実行する（build 時に結果を作って保存させない）。
  // この GET は request を使わないので、これがないと、build 時の事前描画（prerender）で
  // 結果が固定されることがある。DB につなぐ部品の動きには頼らず、ここで明示する（ADR-017）
  await connection();

  const people = await prisma.person.findMany({
    orderBy: { name: "asc" },
  });

  return Response.json(people);
});

export const POST = withAuth(async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "JSON の形式が不正です" }, { status: 400 });
  }

  const input = validatePersonInput(body);
  if (!input.ok) {
    return Response.json({ error: input.error }, { status: 400 });
  }

  try {
    // isMe は渡さない（DB の初期値 false のまま。追加する人は、いつも自分以外）
    const person = await prisma.person.create({ data: input.data });
    return Response.json(person, { status: 201 });
  } catch (e) {
    // 名前の重複は、先に探さずに、DB の一意制約の違反（P2002）で判定する。
    // 探してから作成するまでの間に、同じ名前が入ることがあるため
    if (isPrismaErrorCode(e, "P2002")) {
      return Response.json(
        { error: "同じ名前の人がすでにあります" },
        { status: 409 },
      );
    }
    throw e;
  }
});
