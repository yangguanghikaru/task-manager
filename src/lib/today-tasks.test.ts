import { describe, expect, it } from "vitest";
import {
  classifyTodayTasks,
  type TodayBuckets,
  type TodayTaskInput,
} from "@/lib/today-tasks";

// 前提：today = 2026-12-02（水）、今週の日曜日 = 2026-12-06、自分 = 1、他人 = 2
const TODAY = "2026-12-02";
const ME = 1;
const OTHER = 2;

type BucketName = keyof TodayBuckets<TodayTaskInput>;
const BUCKET_NAMES: BucketName[] = [
  "overdue",
  "today",
  "thisWeek",
  "noDueDate",
  "toConfirm",
];

function task(
  id: number,
  assigneeId: number,
  dueDate: string | null,
  followUpDate: string | null,
  finished = false,
): TodayTaskInput {
  return {
    id,
    assigneeId,
    dueDate,
    followUpDate,
    status: finished ? "FINISHED" : "NOT_STARTED",
  };
}

// タスクが入っている箱の名前を、すべて返す
function bucketsContaining(
  buckets: TodayBuckets<TodayTaskInput>,
  target: TodayTaskInput,
): BucketName[] {
  return BUCKET_NAMES.filter((name) => buckets[name].includes(target));
}

// expected が null のときは「どの箱にも入らない」
// #14（担当者なし）は、schema.prisma で担当者が必須のため書かない
const cases: {
  no: number;
  input: TodayTaskInput;
  expected: BucketName | null;
}[] = [
  { no: 1, input: task(1, ME, "2026-12-01", null), expected: "overdue" },
  { no: 2, input: task(2, ME, "2026-12-02", null), expected: "today" },
  { no: 3, input: task(3, ME, "2026-12-03", null), expected: "thisWeek" },
  { no: 4, input: task(4, ME, "2026-12-06", null), expected: "thisWeek" },
  { no: 5, input: task(5, ME, "2026-12-07", null), expected: null },
  { no: 6, input: task(6, ME, null, null), expected: "noDueDate" },
  { no: 7, input: task(7, ME, "2026-12-01", null, true), expected: null },
  { no: 8, input: task(8, OTHER, null, "2026-12-02"), expected: "toConfirm" },
  { no: 9, input: task(9, OTHER, null, "2026-12-03"), expected: null },
  { no: 10, input: task(10, OTHER, "2026-12-01", null), expected: "toConfirm" },
  { no: 11, input: task(11, OTHER, null, null), expected: null },
  {
    no: 12,
    input: task(12, OTHER, "2026-12-01", "2026-12-05"),
    expected: null,
  },
  {
    no: 13,
    input: task(13, OTHER, null, "2026-12-01", true),
    expected: null,
  },
];

describe("classifyTodayTasks", () => {
  it.each(cases)("#$no → $expected", ({ input, expected }) => {
    const buckets = classifyTodayTasks([input], ME, TODAY);
    expect(bucketsContaining(buckets, input)).toEqual(
      expected === null ? [] : [expected],
    );
  });

  it("overdue は期日の古い順に並ぶ（渡した順や id の順ではない）", () => {
    const older = task(1, ME, "2026-12-01", null); // id が小さい
    const newer = task(2, ME, "2026-11-30", null); // id が大きい
    const buckets = classifyTodayTasks([older, newer], ME, TODAY);
    expect(buckets.overdue).toEqual([newer, older]);
  });

  it("全ケースをまとめて渡しても、2つ以上の箱に入るタスクはない", () => {
    const inputs = cases.map((c) => c.input);
    const buckets = classifyTodayTasks(inputs, ME, TODAY);
    for (const input of inputs) {
      expect(bucketsContaining(buckets, input).length).toBeLessThanOrEqual(1);
    }
  });

  it("箱の中身は、渡したオブジェクトそのもの（同じ参照）である", () => {
    const input = task(1, ME, "2026-12-01", null);
    const buckets = classifyTodayTasks([input], ME, TODAY);
    expect(buckets.overdue[0]).toBe(input);
  });
});
