import { withAuth } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";
import {
  hasSameTagName,
  keywordsFromText,
  keywordsToText,
  validateTagPatch,
} from "@/lib/master-validation";
import { isPrismaErrorCode } from "@/lib/prisma-errors";
import { parseIdParam } from "@/lib/id";

type Params = { params: Promise<{ id: string }> };

const NOT_FOUND_ERROR = "指定されたタグが存在しません";
const DUPLICATE_NAME_ERROR = "同じ名前のタグがすでにあります";

// 技術タグの名前・キーワードの変更（削除は作らない）。
// タグがないことは、update の例外（P2025）で判定する（records/[id] と同じ）。
// ただし名前を変えるときは、同じ名前かを調べるために全部のタグを読むので、そこでも判定する
export const PATCH = withAuth(async function PATCH(
  request: Request,
  { params }: Params,
) {
  const id = parseIdParam((await params).id);
  if (id === null) {
    return Response.json(
      { error: "id は正の整数で指定してください" },
      { status: 400 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "JSON の形式が不正です" }, { status: 400 });
  }

  const patch = validateTagPatch(body);
  if (!patch.ok) {
    return Response.json({ error: patch.error }, { status: 400 });
  }

  // 英字の大文字・小文字だけが違う名前も、同じ名前とみなす（DB の一意制約は、完全に同じ名前だけを防ぐ）。
  // 自分（id）とは比べない（自分の名前の大文字・小文字だけを変える編集は通す）
  if (patch.data.name !== undefined) {
    const tags = await prisma.tag.findMany({
      select: { id: true, name: true },
    });
    // タグがないときは、名前がぶつかっても 409 ではなく 404 にする
    if (!tags.some((tag) => tag.id === id)) {
      return Response.json({ error: NOT_FOUND_ERROR }, { status: 404 });
    }
    if (hasSameTagName(tags, patch.data.name, id)) {
      return Response.json({ error: DUPLICATE_NAME_ERROR }, { status: 409 });
    }
  }

  try {
    const tag = await prisma.tag.update({
      where: { id },
      data: {
        name: patch.data.name,
        keywords:
          patch.data.keywords === undefined
            ? undefined
            : keywordsToText(patch.data.keywords),
      },
    });
    return Response.json({ ...tag, keywords: keywordsFromText(tag.keywords) });
  } catch (e) {
    if (isPrismaErrorCode(e, "P2025")) {
      return Response.json({ error: NOT_FOUND_ERROR }, { status: 404 });
    }
    // 読んだあとに同じ名前が登録されたとき
    if (isPrismaErrorCode(e, "P2002")) {
      return Response.json({ error: DUPLICATE_NAME_ERROR }, { status: 409 });
    }
    throw e;
  }
});
