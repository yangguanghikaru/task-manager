// 「同じ技術タグのタスク」（S3。要件定義書 9章の「ナレッジ機能（保留）」の最小版）の選び方と並べ方。
// Prisma は import しない（候補は API が DB から読む）
import { latestActivity } from "@/lib/search";
import type { TodayTaskStatus } from "@/lib/today-tasks";

// 出す件数の上限
const RELATED_LIMIT = 5;

type TagRef = { id: number; name: string };

export type RelatedCandidate = {
  id: number;
  title: string;
  status: TodayTaskStatus;
  createdAt: Date;
  project: { name: string };
  tags: TagRef[];
  records: { createdAt: Date }[];
};

// GET /api/tasks/[id]/related の1件
export type RelatedTask = {
  id: number;
  title: string;
  status: TodayTaskStatus;
  projectName: string;
  sharedTags: TagRef[]; // 今のタスクと同じタグ（id の順）
};

/**
 * 今のタスクと1つ以上同じタグを持つほかのタスクを、最大5件選ぶ。
 * 並びは、同じタグの数が多い順 → 新しい順（latestActivity。検索と同じ）→ id の大きい順。
 * 今のタスクにタグがなければ空
 */
export function selectRelatedTasks(
  current: { id: number; tags: { id: number }[] },
  candidates: RelatedCandidate[],
): RelatedTask[] {
  const currentIds = new Set(current.tags.map((t) => t.id));
  return candidates
    .filter((task) => task.id !== current.id)
    .map((task) => ({
      task,
      sharedTags: task.tags
        .filter((t) => currentIds.has(t.id))
        .sort((a, b) => a.id - b.id),
      latest: latestActivity(task).getTime(),
    }))
    .filter(({ sharedTags }) => sharedTags.length > 0)
    .sort(
      (a, b) =>
        b.sharedTags.length - a.sharedTags.length ||
        b.latest - a.latest ||
        b.task.id - a.task.id,
    )
    .slice(0, RELATED_LIMIT)
    .map(({ task, sharedTags }) => ({
      id: task.id,
      title: task.title,
      status: task.status,
      projectName: task.project.name,
      sharedTags,
    }));
}
