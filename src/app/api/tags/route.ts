import { connection } from "next/server";
import { withAuth } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";
import {
  hasSameTagName,
  keywordsFromText,
  keywordsToText,
  validateTagInput,
} from "@/lib/master-validation";
import { isPrismaErrorCode } from "@/lib/prisma-errors";

// 技術タグ（F11）。キーワードは、DB では改行でつないだ文字列、API では文字列の配列で扱う

const DUPLICATE_NAME_ERROR = "同じ名前のタグがすでにあります";

export const GET = withAuth(async function GET() {
  // リクエストのたびに実行する（ADR-017）
  await connection();

  // 登録順（id の順）
  const tags = await prisma.tag.findMany({ orderBy: { id: "asc" } });

  return Response.json(
    tags.map((tag) => ({ ...tag, keywords: keywordsFromText(tag.keywords) })),
  );
});

export const POST = withAuth(async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "JSON の形式が不正です" }, { status: 400 });
  }

  const input = validateTagInput(body);
  if (!input.ok) {
    return Response.json({ error: input.error }, { status: 400 });
  }

  // 英字の大文字・小文字だけが違う名前も、同じ名前とみなす（DB の一意制約は、完全に同じ名前だけを防ぐ）
  const tags = await prisma.tag.findMany({ select: { id: true, name: true } });
  if (hasSameTagName(tags, input.data.name)) {
    return Response.json({ error: DUPLICATE_NAME_ERROR }, { status: 409 });
  }

  try {
    const tag = await prisma.tag.create({
      data: {
        name: input.data.name,
        keywords: keywordsToText(input.data.keywords),
      },
    });
    return Response.json(
      { ...tag, keywords: keywordsFromText(tag.keywords) },
      { status: 201 },
    );
  } catch (e) {
    // 読んだあとに同じ名前が登録されたときは、DB の一意制約の違反（P2002）で判定する（people と同じ）
    if (isPrismaErrorCode(e, "P2002")) {
      return Response.json({ error: DUPLICATE_NAME_ERROR }, { status: 409 });
    }
    throw e;
  }
});
