import { describe, expect, it } from "vitest";
import { selectRelatedTasks } from "@/lib/related-tasks";

const TAG = {
  1: { id: 1, name: "権限" },
  2: { id: 2, name: "フロー" },
  3: { id: 3, name: "レポート・ダッシュボード" },
  4: { id: 4, name: "Apex" },
} as const;

// 候補を作る。latest は「最後に記録を書いた日時」（記録1件として持たせる）
function candidate(id: number, tagIds: (1 | 2 | 3 | 4)[], latest: string) {
  return {
    id,
    title: `タスク${id}`,
    status: "NOT_STARTED" as const,
    createdAt: new Date("2026-11-01T00:00:00Z"),
    project: { name: "プロジェクト1" },
    tags: tagIds.map((t) => TAG[t]),
    records: [{ createdAt: new Date(latest) }],
  };
}

const X = candidate(5, [1], "2026-12-10T00:00:00Z");
const Y = candidate(6, [1, 4], "2026-12-01T00:00:00Z");
const Z = candidate(7, [4], "2026-12-11T00:00:00Z");

describe("selectRelatedTasks", () => {
  it("#9 同じタグの数が多い順 → 新しい順", () => {
    const result = selectRelatedTasks({ id: 22, tags: [TAG[1], TAG[4]] }, [
      X,
      Y,
      Z,
    ]);
    expect(result.map((t) => t.id)).toEqual([6, 7, 5]);
  });

  it("#10 今のタスク自身は出さない", () => {
    const self = candidate(22, [1, 4], "2026-12-12T00:00:00Z");
    const result = selectRelatedTasks({ id: 22, tags: [TAG[1], TAG[4]] }, [
      self,
      X,
    ]);
    expect(result.map((t) => t.id)).toEqual([5]);
  });

  it("#11 最大5件（新しい順）", () => {
    const candidates = [1, 2, 3, 4, 5, 6, 7].map((day) =>
      candidate(100 + day, [1], `2026-12-0${day}T00:00:00Z`),
    );
    const result = selectRelatedTasks({ id: 22, tags: [TAG[1]] }, candidates);
    expect(result.map((t) => t.id)).toEqual([107, 106, 105, 104, 103]);
  });

  it("#12 今のタスクにタグがなければ空", () => {
    expect(selectRelatedTasks({ id: 22, tags: [] }, [X, Y, Z])).toEqual([]);
  });

  it("#13 sharedTags は id の順", () => {
    const result = selectRelatedTasks({ id: 22, tags: [TAG[4], TAG[1]] }, [Y]);
    expect(result[0].sharedTags).toEqual([TAG[1], TAG[4]]);
  });

  it("#14 同じタグがない候補は出さない", () => {
    const W = candidate(8, [2, 3], "2026-12-12T00:00:00Z");
    expect(selectRelatedTasks({ id: 22, tags: [TAG[1]] }, [W])).toEqual([]);
  });
});
