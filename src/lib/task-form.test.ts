import { describe, expect, it } from "vitest";
import {
  buildTaskPatch,
  fixOfCandidates,
  type TaskFormValues,
} from "@/lib/task-form";

describe("buildTaskPatch", () => {
  // 今の値。担当者は他人（2）、自分は 1
  const initial: TaskFormValues = {
    title: "Task A",
    projectId: "1",
    kind: "FIX",
    fixOfId: "22",
    status: "NOT_STARTED",
    assigneeId: "2",
    requesterId: "3",
    requestedDate: "2026-12-01",
    dueDate: "2026-12-10",
    followUpDate: "2026-12-05",
    sourceUrl: "https://example.com",
  };

  it.each<{
    no: string;
    note: string;
    initialDiff?: Partial<TaskFormValues>;
    formDiff: Partial<TaskFormValues>;
    expected: Record<string, unknown>;
  }>([
    { no: "P1", note: "何も変えていない", formDiff: {}, expected: {} },
    {
      no: "P2",
      note: "タイトルの前後の空白だけ",
      formDiff: { title: "  Task A  " },
      expected: {},
    },
    {
      no: "P3",
      note: "タイトルを変える",
      formDiff: { title: "Task B" },
      expected: { title: "Task B" },
    },
    {
      no: "P4",
      note: "タイトルは入力のまま送る（API が trim する）",
      formDiff: { title: " Task B " },
      expected: { title: " Task B " },
    },
    {
      no: "P5",
      note: "期日を空にする",
      formDiff: { dueDate: "" },
      expected: { dueDate: null },
    },
    {
      no: "P6",
      note: "依頼日を変える",
      formDiff: { requestedDate: "2026-12-02" },
      expected: { requestedDate: "2026-12-02" },
    },
    {
      no: "P7",
      note: "担当者を自分にする（確認日は画面で空になっている）",
      formDiff: { assigneeId: "1", followUpDate: "" },
      expected: { assigneeId: 1, followUpDate: null },
    },
    {
      no: "P8",
      note: "依頼者を空にする",
      formDiff: { requesterId: "" },
      expected: { requesterId: null },
    },
    {
      no: "P9",
      note: "URL を空白だけにする",
      formDiff: { sourceUrl: "   " },
      expected: { sourceUrl: null },
    },
    {
      no: "P10",
      note: "URL の前後の空白だけ",
      formDiff: { sourceUrl: " https://example.com " },
      expected: {},
    },
    {
      no: "P11",
      note: "ステータスを変える",
      formDiff: { status: "FINISHED" },
      expected: { status: "FINISHED" },
    },
    {
      no: "P12",
      note: "種類が修正で、修正元を変える",
      formDiff: { fixOfId: "23" },
      expected: { fixOfId: 23 },
    },
    {
      no: "P13",
      note: "種類が修正のときに、修正元を外す",
      formDiff: { fixOfId: "" },
      expected: { fixOfId: null },
    },
    {
      no: "P14",
      note: "種類を修正以外にしても、修正元は送らない",
      formDiff: { kind: "NEW" },
      expected: { kind: "NEW" },
    },
    {
      no: "P15",
      note: "種類が修正以外なら、修正元が変わっていても送らない（プロジェクトを変えて戻した）",
      initialDiff: { kind: "NEW" },
      formDiff: { fixOfId: "" },
      expected: {},
    },
    {
      no: "P16",
      note: "プロジェクトを変えて、修正元が空になる",
      formDiff: { projectId: "2", fixOfId: "" },
      expected: { projectId: 2, fixOfId: null },
    },
    {
      no: "P17",
      note: "種類が修正以外でも、プロジェクトを変えて空になれば送る",
      initialDiff: { kind: "NEW" },
      formDiff: { projectId: "2", fixOfId: "" },
      expected: { projectId: 2, fixOfId: null },
    },
    {
      no: "P18",
      note: "変えたプロジェクトの修正元を選ぶ",
      formDiff: { projectId: "2", fixOfId: "30" },
      expected: { projectId: 2, fixOfId: 30 },
    },
    {
      no: "P19",
      note: "修正元が空のままなら送らない",
      initialDiff: { fixOfId: "" },
      formDiff: { projectId: "2" },
      expected: { projectId: 2 },
    },
    {
      no: "P20",
      note: "修正に変えて、修正元を選ぶ",
      initialDiff: { kind: "NEW", fixOfId: "" },
      formDiff: { kind: "FIX", fixOfId: "23" },
      expected: { kind: "FIX", fixOfId: 23 },
    },
  ])("$no $note", ({ initialDiff, formDiff, expected }) => {
    const before = { ...initial, ...initialDiff };
    expect(buildTaskPatch(before, { ...before, ...formDiff })).toEqual(
      expected,
    );
  });
});

describe("fixOfCandidates", () => {
  const tasks = [
    { id: 1, projectId: 1, createdAt: "2026-12-01T00:00:00.000Z" },
    { id: 2, projectId: 1, createdAt: "2026-12-03T00:00:00.000Z" },
    { id: 3, projectId: 2, createdAt: "2026-12-02T00:00:00.000Z" },
    {
      id: 4,
      projectId: 1,
      createdAt: "2026-12-03T00:00:00.000Z",
      status: "FINISHED",
    },
    { id: 5, projectId: 1, createdAt: "2026-12-02T00:00:00.000Z" },
  ];
  const ids = (list: { id: number }[]) => list.map((t) => t.id);

  it("F1 プロジェクトを選んでいないときは空", () => {
    expect(fixOfCandidates(tasks, "")).toEqual([]);
  });

  it("F2 そのプロジェクトのタスクを、新しい順（同じ日時なら id の大きい順）に並べる。完了も含む", () => {
    expect(ids(fixOfCandidates(tasks, "1"))).toEqual([4, 2, 5, 1]);
  });

  it("F3 このタスク自身を外す", () => {
    expect(ids(fixOfCandidates(tasks, "1", 2))).toEqual([4, 5, 1]);
  });

  it("F4 該当するタスクがない", () => {
    expect(fixOfCandidates(tasks, "9")).toEqual([]);
  });

  it("F5 元の配列は並べ替えない", () => {
    fixOfCandidates(tasks, "1");
    expect(ids(tasks)).toEqual([1, 2, 3, 4, 5]);
  });
});
