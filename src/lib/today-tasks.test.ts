import { describe, expect, it } from "vitest";
import {
  classifyTodayTasks,
  formatConfirmDate,
  getConfirmDate,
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

  describe("日付が同じときは、id の小さい順に並ぶ（id の大きいほうを先に渡す）", () => {
    it("overdue", () => {
      const big = task(2, ME, "2026-12-01", null);
      const small = task(1, ME, "2026-12-01", null);
      const buckets = classifyTodayTasks([big, small], ME, TODAY);
      expect(buckets.overdue).toEqual([small, big]);
    });

    it("thisWeek", () => {
      const big = task(2, ME, "2026-12-04", null);
      const small = task(1, ME, "2026-12-04", null);
      const buckets = classifyTodayTasks([big, small], ME, TODAY);
      expect(buckets.thisWeek).toEqual([small, big]);
    });

    it("toConfirm", () => {
      const big = task(2, OTHER, null, "2026-12-01");
      const small = task(1, OTHER, null, "2026-12-01");
      const buckets = classifyTodayTasks([big, small], ME, TODAY);
      expect(buckets.toConfirm).toEqual([small, big]);
    });
  });

  it("toConfirm は「確認する日」の古い順に並ぶ（入力した確認日と、期日から計算した日が混ざる）", () => {
    const byFollowUp1130 = task(1, OTHER, "2026-11-25", "2026-11-30"); // 確認日 11-30（期日は見ない）
    const byDue1128 = task(2, OTHER, "2026-11-28", null); // 期日の7日前 → 11-21
    const byFollowUp1202 = task(3, OTHER, null, "2026-12-02"); // 確認日 12-02
    const byDue1201 = task(4, OTHER, "2026-12-01", null); // 期日の7日前 → 11-24
    const buckets = classifyTodayTasks(
      [byFollowUp1130, byDue1128, byFollowUp1202, byDue1201],
      ME,
      TODAY,
    );
    expect(buckets.toConfirm).toEqual([
      byDue1128,
      byDue1201,
      byFollowUp1130,
      byFollowUp1202,
    ]);
  });

  describe("確認日が空なら、期日の7日前で判定する（今日 2026-11-29、担当は他人）", () => {
    const today = "2026-11-29";
    it.each([
      { dueDate: "2026-12-06", expected: ["toConfirm"], note: "7日前が今日" },
      { dueDate: "2026-12-07", expected: [], note: "7日前が明日" },
      {
        dueDate: "2026-11-28",
        expected: ["toConfirm"],
        note: "期日が過ぎている",
      },
    ])("期日 $dueDate（$note）→ $expected", ({ dueDate, expected }) => {
      const input = task(1, OTHER, dueDate, null);
      const buckets = classifyTodayTasks([input], ME, today);
      expect(bucketsContaining(buckets, input)).toEqual(expected);
    });
  });

  it.each(["IN_PROGRESS", "PENDING_CONFIRMATION"] as const)(
    "ステータスが %s のタスクも、未完了として振り分けられる",
    (status) => {
      const mine = { ...task(1, ME, "2026-12-01", null), status };
      const delegated = { ...task(2, OTHER, null, "2026-12-01"), status };
      const buckets = classifyTodayTasks([mine, delegated], ME, TODAY);
      expect(buckets.overdue).toEqual([mine]);
      expect(buckets.toConfirm).toEqual([delegated]);
    },
  );

  it("今日が日曜日（2026-12-06）のとき、thisWeek は空になる", () => {
    const sunday = "2026-12-06";
    const dueToday = task(1, ME, "2026-12-06", null);
    const dueNextMonday = task(2, ME, "2026-12-07", null);
    const buckets = classifyTodayTasks([dueToday, dueNextMonday], ME, sunday);
    expect(buckets.thisWeek).toEqual([]);
    expect(buckets.today).toEqual([dueToday]);
    expect(bucketsContaining(buckets, dueNextMonday)).toEqual([]);
  });
});

describe("getConfirmDate", () => {
  it.each([
    // 既存のケース（ADR-016 に合わせて期待値を変更）
    {
      note: "確認日だけある → 確認日",
      dueDate: null,
      followUpDate: "2026-12-01",
      expected: { source: "followUp", date: "2026-12-01" },
    },
    {
      note: "期日だけある → 期日の7日前",
      dueDate: "2026-12-01",
      followUpDate: null,
      expected: { source: "auto", date: "2026-11-24" },
    },
    {
      note: "両方ある → 確認日（期日は見ない）",
      dueDate: "2026-11-25",
      followUpDate: "2026-12-01",
      expected: { source: "followUp", date: "2026-12-01" },
    },
    {
      note: "両方ない → null",
      dueDate: null,
      followUpDate: null,
      expected: null,
    },
    // ADR-016 の仕様のケース
    {
      note: "確認日 12-01・期日なし → 確認日",
      dueDate: null,
      followUpDate: "2026-12-01",
      expected: { source: "followUp", date: "2026-12-01" },
    },
    {
      note: "確認日なし・期日 12-08 → 期日の7日前",
      dueDate: "2026-12-08",
      followUpDate: null,
      expected: { source: "auto", date: "2026-12-01" },
    },
    {
      note: "確認日 12-05・期日 12-08 → 確認日",
      dueDate: "2026-12-08",
      followUpDate: "2026-12-05",
      expected: { source: "followUp", date: "2026-12-05" },
    },
    {
      note: "確認日 12-10・期日 12-08 → 期日より後でも確認日",
      dueDate: "2026-12-08",
      followUpDate: "2026-12-10",
      expected: { source: "followUp", date: "2026-12-10" },
    },
    {
      note: "両方なし → null（仕様のケース）",
      dueDate: null,
      followUpDate: null,
      expected: null,
    },
  ])("$note", ({ dueDate, followUpDate, expected }) => {
    expect(getConfirmDate({ dueDate, followUpDate })).toEqual(expected);
  });
});

// 前提：today = 2026-12-08（火）。このブロックだけ、上の TODAY とは別の日にする
describe("formatConfirmDate", () => {
  const today = "2026-12-08";

  it.each([
    {
      note: "C1 確認日があれば、それをそのまま出す",
      dueDate: "2026-12-31",
      followUpDate: "2026-12-20",
      expected: "12/20（日）",
    },
    {
      note: "C2 確認日がなければ、期日の7日前と注記",
      dueDate: "2026-12-20",
      followUpDate: null,
      expected: "12/13（日）（期日の7日前）",
    },
    {
      note: "C3 両方なし",
      dueDate: null,
      followUpDate: null,
      expected: "—",
    },
    {
      note: "C4 7日前が年をまたぐ（年が today と違えば年を出す）",
      dueDate: "2027-01-10",
      followUpDate: null,
      expected: "2027/1/3（日）（期日の7日前）",
    },
  ])("$note", ({ dueDate, followUpDate, expected }) => {
    expect(formatConfirmDate({ dueDate, followUpDate }, today)).toBe(expected);
  });
});
