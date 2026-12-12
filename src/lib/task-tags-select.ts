// タスクの技術タグを返すときの項目と並び。GET・PATCH /api/tasks/[id] と、タグの付け外しの API で共通にする
import type { Prisma } from "@/generated/prisma/client";

// { id, name }[]、id の順
export const TASK_TAGS_SELECT = {
  select: { id: true, name: true },
  orderBy: { id: "asc" },
} satisfies Prisma.Task$tagsArgs;
