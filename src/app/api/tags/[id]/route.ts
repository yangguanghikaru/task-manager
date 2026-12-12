import { prisma } from "@/lib/prisma";
import {
  keywordsFromText,
  keywordsToText,
  validateTagPatch,
} from "@/lib/master-validation";
import { isPrismaErrorCode } from "@/lib/prisma-errors";
import { parseTaskId } from "@/lib/task-validation";

type Params = { params: Promise<{ id: string }> };

// 技術タグの名前・キーワードの変更（削除は作らない）。
// タグがないことは、先に探さずに、update の例外（P2025）で判定する（records/[id] と同じ）
export async function PATCH(request: Request, { params }: Params) {
  const id = parseTaskId((await params).id);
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
      return Response.json(
        { error: "指定されたタグが存在しません" },
        { status: 404 },
      );
    }
    if (isPrismaErrorCode(e, "P2002")) {
      return Response.json(
        { error: "同じ名前のタグがすでにあります" },
        { status: 409 },
      );
    }
    throw e;
  }
}
