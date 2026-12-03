import { describe, expect, it } from "vitest";
import {
  countUnfinishedByProject,
  filterByProject,
  resolveProjectFilter,
  resolveSelectedTask,
  sortTaskList,
} from "@/lib/task-list";

describe("resolveProjectFilter", () => {
  const projects = [{ id: 1 }, { id: 2 }];

  it.each([
    {
      no: 1,
      note: "パラメーターなし",
      param: null,
      expected: { projectId: null, notFound: false },
    },
    {
      no: 2,
      note: "進行中のプロジェクトの id",
      param: "1",
      expected: { projectId: 1, notFound: false },
    },
    {
      no: 3,
      note: "数字でない",
      param: "abc",
      expected: { projectId: null, notFound: true },
    },
    {
      no: 4,
      note: "存在しない id",
      param: "999",
      expected: { projectId: null, notFound: true },
    },
    {
      no: 5,
      note: "空の値",
      param: "",
      expected: { projectId: null, notFound: false },
    },
    {
      no: 6,
      note: "先頭が0の数字",
      param: "01",
      expected: { projectId: null, notFound: true },
    },
  ])("#$no $note（$param）", ({ param, expected }) => {
    expect(resolveProjectFilter(param, projects)).toEqual(expected);
  });
});

describe("filterByProject", () => {
  const task1 = { id: 1, projectId: 1 };
  const task2 = { id: 2, projectId: 2 };

  it("#7 すべて（null）→ 全件", () => {
    expect(filterByProject([task1, task2], null)).toEqual([task1, task2]);
  });

  it("#8 プロジェクトを指定 → そのプロジェクトのタスクだけ", () => {
    expect(filterByProject([task1, task2], 1)).toEqual([task1]);
  });
});

describe("countUnfinishedByProject", () => {
  it("#9 完了を除いて数える", () => {
    const { byProject } = countUnfinishedByProject(
      [
        { projectId: 1, status: "NOT_STARTED" },
        { projectId: 1, status: "PENDING_CONFIRMATION" },
        { projectId: 1, status: "FINISHED" },
      ],
      [1],
    );
    expect(byProject.get(1)).toBe(2);
  });

  it("#10 「すべて」は合計", () => {
    const { total } = countUnfinishedByProject(
      [
        { projectId: 1, status: "NOT_STARTED" },
        { projectId: 1, status: "IN_PROGRESS" },
        { projectId: 2, status: "NOT_STARTED" },
      ],
      [1, 2],
    );
    expect(total).toBe(3);
  });

  it("#11 完了だけのプロジェクトは 0", () => {
    const { byProject } = countUnfinishedByProject(
      [{ projectId: 2, status: "FINISHED" }],
      [1, 2],
    );
    expect(byProject.get(2)).toBe(0);
  });

  it("#12 タスクなしは 0", () => {
    const { total, byProject } = countUnfinishedByProject([], [1]);
    expect(total).toBe(0);
    expect(byProject.get(1)).toBe(0);
  });

  it("#18 projectIds にないプロジェクトのタスクは、total だけに数える", () => {
    const { total, byProject } = countUnfinishedByProject(
      [
        { projectId: 1, status: "NOT_STARTED" },
        { projectId: 3, status: "NOT_STARTED" },
      ],
      [1],
    );
    expect(total).toBe(2);
    expect(byProject.get(1)).toBe(1);
    expect(byProject.has(3)).toBe(false);
  });
});

describe("sortTaskList", () => {
  it.each([
    {
      no: 13,
      note: "期日の昇順",
      input: [
        { id: 1, dueDate: "2026-12-10" },
        { id: 2, dueDate: "2026-12-05" },
      ],
      expectedIds: [2, 1],
    },
    {
      no: 14,
      note: "期日なしは末尾",
      input: [
        { id: 1, dueDate: null },
        { id: 2, dueDate: "2026-12-05" },
      ],
      expectedIds: [2, 1],
    },
    {
      no: 15,
      note: "同じ期日は id の小さい順",
      input: [
        { id: 3, dueDate: "2026-12-05" },
        { id: 1, dueDate: "2026-12-05" },
      ],
      expectedIds: [1, 3],
    },
    {
      no: 16,
      note: "期日なし同士も id の小さい順",
      input: [
        { id: 4, dueDate: null },
        { id: 2, dueDate: null },
      ],
      expectedIds: [2, 4],
    },
  ])("#$no $note", ({ input, expectedIds }) => {
    expect(sortTaskList(input).map((t) => t.id)).toEqual(expectedIds);
  });

  it("#17 元の配列を変えない", () => {
    const input = [
      { id: 1, dueDate: "2026-12-10" },
      { id: 2, dueDate: "2026-12-05" },
    ];
    sortTaskList(input);
    expect(input.map((t) => t.id)).toEqual([1, 2]);
  });
});

describe("resolveSelectedTask", () => {
  const task1 = { id: 1 };
  const task2 = { id: 2 };

  it.each([
    { no: 19, note: "パラメーターなし", param: null, expected: null },
    { no: 20, note: "一覧にある id", param: "2", expected: task2 },
    { no: 21, note: "数字でない", param: "abc", expected: null },
    { no: 22, note: "空の値", param: "", expected: null },
    { no: 23, note: "先頭が0の数字", param: "01", expected: null },
    { no: 24, note: "一覧にない id", param: "3", expected: null },
  ])("#$no $note（$param）", ({ param, expected }) => {
    expect(resolveSelectedTask(param, [task1, task2])).toEqual(expected);
  });
});
