import { describe, expect, it } from "vitest";
import {
  countUnfinishedByProject,
  filterByProject,
  filterTasks,
  needsFinished,
  resolveProjectFilter,
  resolveSelectedTask,
  resolveTaskFilters,
  sortTaskList,
  type TaskFilters,
} from "@/lib/task-list";
import type { TodayTaskStatus } from "@/lib/today-tasks";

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

  it("#53 大きい id は null（安全な範囲を超える id は、丸めた数で一致させない）", () => {
    // Number("99999999999999999999") は 1e20 に丸められる。丸めた数の id のタスクがあっても選ばない
    const rounded = { id: Number("99999999999999999999") };
    expect(resolveSelectedTask("99999999999999999999", [rounded])).toBeNull();
  });
});

describe("resolveTaskFilters", () => {
  const people = [
    { id: 1, isMe: true },
    { id: 2, isMe: false },
    { id: 3, isMe: false },
  ];
  const noParams = {
    status: null,
    assignee: null,
    requester: null,
    due: null,
    tag: null,
  };
  const initial = {
    status: "UNFINISHED",
    assigneeId: null,
    requesterId: null,
    due: null,
    tag: null,
  };

  it.each([
    { no: 25, note: "パラメーターなし", params: {}, expected: {} },
    {
      no: 26,
      note: "status=FINISHED",
      params: { status: "FINISHED" },
      expected: { status: "FINISHED" },
    },
    {
      no: 27,
      note: "status=ALL",
      params: { status: "ALL" },
      expected: { status: "ALL" },
    },
    {
      no: 28,
      note: "status=finished（小文字）は初期値",
      params: { status: "finished" },
      expected: { status: "UNFINISHED" },
    },
    {
      no: 29,
      note: "status が空なら初期値",
      params: { status: "" },
      expected: { status: "UNFINISHED" },
    },
    {
      no: 30,
      note: "担当者は自分も選べる",
      params: { assignee: "1" },
      expected: { assigneeId: 1 },
    },
    {
      no: 31,
      note: "担当者が存在しない id なら初期値",
      params: { assignee: "999" },
      expected: { assigneeId: null },
    },
    {
      no: 32,
      note: "担当者の先頭が0の数字なら初期値",
      params: { assignee: "01" },
      expected: { assigneeId: null },
    },
    {
      no: 33,
      note: "依頼者が他人の id",
      params: { requester: "2" },
      expected: { requesterId: 2 },
    },
    {
      no: 34,
      note: "依頼者に自分は選べない",
      params: { requester: "1" },
      expected: { requesterId: null },
    },
    {
      no: 35,
      note: "requester=none は依頼者なし",
      params: { requester: "none" },
      expected: { requesterId: "NONE" },
    },
    {
      no: 36,
      note: "due=week",
      params: { due: "week" },
      expected: { due: "week" },
    },
    {
      no: 37,
      note: "due=WEEK（大文字）は初期値",
      params: { due: "WEEK" },
      expected: { due: null },
    },
  ])("#$no $note", ({ params, expected }) => {
    // 指定していない項目は、初期値のままであることも確かめる
    expect(resolveTaskFilters({ ...noParams, ...params }, people, [])).toEqual({
      ...initial,
      ...expected,
    });
  });
});

describe("filterTasks", () => {
  type Task = {
    id: number;
    status: TodayTaskStatus;
    dueDate: string | null;
    assignee: { id: number };
    requester: { id: number } | null;
    tags: { id: number }[];
  };
  type Case = {
    no: number;
    note: string;
    today?: string; // 省略したら "2026-12-09"（水）。今週の日曜日は "2026-12-13"
    filters: Partial<TaskFilters>;
    tasks: Partial<Task>[]; // id は、並び順に 1, 2, 3, … を付ける
    expectedIds: number[];
  };

  const initial: TaskFilters = {
    status: "UNFINISHED",
    assigneeId: null,
    requesterId: null,
    due: null,
    tag: null,
  };
  const baseTask: Omit<Task, "id"> = {
    status: "NOT_STARTED",
    dueDate: null,
    assignee: { id: 1 },
    requester: null,
    tags: [],
  };

  it.each<Case>([
    {
      no: 38,
      note: "未完了すべて → 完了は出ない",
      filters: { status: "UNFINISHED" },
      tasks: [
        { status: "NOT_STARTED" },
        { status: "IN_PROGRESS" },
        { status: "PENDING_CONFIRMATION" },
        { status: "FINISHED" },
      ],
      expectedIds: [1, 2, 3],
    },
    {
      no: 39,
      note: "進行中 → 進行中だけ",
      filters: { status: "IN_PROGRESS" },
      tasks: [
        { status: "NOT_STARTED" },
        { status: "IN_PROGRESS" },
        { status: "FINISHED" },
      ],
      expectedIds: [2],
    },
    {
      no: 40,
      note: "完了を含むすべて → 完了も出る",
      filters: { status: "ALL" },
      tasks: [{ status: "NOT_STARTED" }, { status: "FINISHED" }],
      expectedIds: [1, 2],
    },
    {
      no: 41,
      note: "担当者を指定 → その担当者だけ",
      filters: { assigneeId: 2 },
      tasks: [{ assignee: { id: 1 } }, { assignee: { id: 2 } }],
      expectedIds: [2],
    },
    {
      no: 42,
      note: "依頼者を指定 → その依頼者だけ",
      filters: { requesterId: 3 },
      tasks: [
        { requester: { id: 2 } },
        { requester: { id: 3 } },
        { requester: null },
      ],
      expectedIds: [2],
    },
    {
      no: 43,
      note: "依頼者なし → 依頼者が null のタスクだけ",
      filters: { requesterId: "NONE" },
      tasks: [{ requester: { id: 2 } }, { requester: null }],
      expectedIds: [2],
    },
    {
      no: 44,
      note: "期限切れ → 昨日は出る、今日は出ない",
      filters: { due: "overdue" },
      tasks: [
        { dueDate: "2026-12-08" },
        { dueDate: "2026-12-09" },
        { dueDate: null },
      ],
      expectedIds: [1],
    },
    {
      no: 45,
      note: "今日 → 今日だけ",
      filters: { due: "today" },
      tasks: [
        { dueDate: "2026-12-08" },
        { dueDate: "2026-12-09" },
        { dueDate: "2026-12-10" },
        { dueDate: null },
      ],
      expectedIds: [2],
    },
    {
      no: 46,
      note: "今週 → 明日から日曜日まで",
      filters: { due: "week" },
      tasks: [
        { dueDate: "2026-12-09" },
        { dueDate: "2026-12-10" },
        { dueDate: "2026-12-13" },
        { dueDate: "2026-12-14" },
        { dueDate: null },
      ],
      expectedIds: [2, 3],
    },
    {
      no: 47,
      note: "今日が日曜日なら、今週は空",
      today: "2026-12-13",
      filters: { due: "week" },
      tasks: [{ dueDate: "2026-12-13" }, { dueDate: "2026-12-14" }],
      expectedIds: [],
    },
    {
      no: 48,
      note: "期日なし → 期日が null のタスクだけ",
      filters: { due: "none" },
      tasks: [{ dueDate: "2026-12-09" }, { dueDate: null }],
      expectedIds: [2],
    },
    {
      no: 49,
      note: "完了を含むすべて＋期限切れ → 完了したタスクも出る",
      filters: { status: "ALL", due: "overdue" },
      tasks: [
        { status: "FINISHED", dueDate: "2026-12-08" },
        { status: "FINISHED", dueDate: "2026-12-09" },
      ],
      expectedIds: [1],
    },
    {
      no: 50,
      note: "担当者＋今日 → 両方を満たすタスクだけ",
      filters: { assigneeId: 2, due: "today" },
      tasks: [
        { assignee: { id: 2 }, dueDate: "2026-12-09" },
        { assignee: { id: 2 }, dueDate: "2026-12-10" },
        { assignee: { id: 1 }, dueDate: "2026-12-09" },
      ],
      expectedIds: [1],
    },
  ])("#$no $note", ({ today = "2026-12-09", filters, tasks, expectedIds }) => {
    const input = tasks.map((t, i) => ({ ...baseTask, ...t, id: i + 1 }));
    const result = filterTasks(input, { ...initial, ...filters }, today);
    expect(result.map((t) => t.id)).toEqual(expectedIds);
  });
});

describe("resolveTaskFilters（技術タグ）", () => {
  const noParams = {
    status: null,
    assignee: null,
    requester: null,
    due: null,
    tag: null,
  };
  const tags = [{ id: 1 }];

  it.each([
    { no: "T1", note: "ある id", tag: "1", expected: 1 },
    { no: "T2", note: "none はタグなし", tag: "none", expected: "NONE" },
    { no: "T3", note: "ないタグの id は すべて", tag: "99", expected: null },
    { no: "T4", note: "先頭が0の数字は すべて", tag: "01", expected: null },
    { no: "T5", note: "指定なし（null）は すべて", tag: null, expected: null },
  ])("$no $note", ({ tag, expected }) => {
    expect(resolveTaskFilters({ ...noParams, tag }, [], tags).tag).toBe(
      expected,
    );
  });
});

describe("filterTasks（技術タグ）", () => {
  const today = "2026-12-09";
  const base = {
    status: "NOT_STARTED" as const,
    dueDate: null,
    assignee: { id: 1 },
    requester: null,
  };
  const tasks = [
    { ...base, id: 1, title: "A", tags: [{ id: 1 }, { id: 4 }] },
    { ...base, id: 2, title: "B", tags: [{ id: 4 }] },
    { ...base, id: 3, title: "C", tags: [] },
  ];
  const initial: TaskFilters = {
    status: "UNFINISHED",
    assigneeId: null,
    requesterId: null,
    due: null,
    tag: null,
  };

  it.each([
    { no: "T6", note: "タグ 1", tag: 1, expected: ["A"] },
    { no: "T7", note: "タグなし", tag: "NONE" as const, expected: ["C"] },
    { no: "T8", note: "すべて", tag: null, expected: ["A", "B", "C"] },
  ])("$no $note", ({ tag, expected }) => {
    const result = filterTasks(tasks, { ...initial, tag }, today);
    expect(result.map((t) => t.title)).toEqual(expected);
  });
});

describe("needsFinished", () => {
  it("#51 完了・完了を含むすべて → true", () => {
    expect(needsFinished("FINISHED")).toBe(true);
    expect(needsFinished("ALL")).toBe(true);
  });

  it("#52 未完了すべて・進行中 → false", () => {
    expect(needsFinished("UNFINISHED")).toBe(false);
    expect(needsFinished("IN_PROGRESS")).toBe(false);
  });
});
