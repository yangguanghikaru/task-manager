import { describe, expect, it } from "vitest";
import {
  isFollowUpDateAllowed,
  isValidDelegatedTaskDates,
  parseIncludeFinished,
  parseTaskId,
  resolveCompletedAt,
  validateTaskPatch,
} from "@/lib/task-validation";
import type { TodayTaskStatus } from "@/lib/today-tasks";

const ME = 1;
const OTHER = 2;

describe("isValidDelegatedTaskDates", () => {
  it.each([
    {
      note: "担当者が自分で、両方空",
      assigneeId: ME,
      dueDate: null,
      followUpDate: null,
      expected: true,
    },
    {
      note: "担当者が他人で、両方空",
      assigneeId: OTHER,
      dueDate: null,
      followUpDate: null,
      expected: false,
    },
    {
      note: "担当者が他人で、期日だけある",
      assigneeId: OTHER,
      dueDate: "2026-12-01",
      followUpDate: null,
      expected: true,
    },
    {
      note: "担当者が他人で、確認日だけある",
      assigneeId: OTHER,
      dueDate: null,
      followUpDate: "2026-12-01",
      expected: true,
    },
  ])("$note → $expected", ({ assigneeId, dueDate, followUpDate, expected }) => {
    expect(
      isValidDelegatedTaskDates({
        assigneeId,
        meId: ME,
        dueDate,
        followUpDate,
      }),
    ).toBe(expected);
  });
});

describe("isFollowUpDateAllowed", () => {
  it.each([
    {
      no: 1,
      note: "自分のタスク、確認日なし",
      assigneeId: ME,
      followUpDate: null,
      expected: true,
    },
    {
      no: 2,
      note: "自分のタスク、確認日あり",
      assigneeId: ME,
      followUpDate: "2026-12-10",
      expected: false,
    },
    {
      no: 3,
      note: "他人のタスク、確認日あり",
      assigneeId: OTHER,
      followUpDate: "2026-12-10",
      expected: true,
    },
    {
      no: 4,
      note: "他人のタスク、確認日なし",
      assigneeId: OTHER,
      followUpDate: null,
      expected: true,
    },
  ])("#$no $note → $expected", ({ assigneeId, followUpDate, expected }) => {
    expect(isFollowUpDateAllowed({ assigneeId, meId: ME, followUpDate })).toBe(
      expected,
    );
  });
});

describe("parseIncludeFinished", () => {
  it.each([
    { no: 1, note: "パラメーターなし", param: null, expected: false },
    { no: 2, note: "含める", param: "true", expected: true },
    { no: 3, note: "明示して含めない", param: "false", expected: false },
    { no: 4, note: "正しくない値", param: "yes", expected: null },
  ])("#$no $note（$param）→ $expected", ({ param, expected }) => {
    expect(parseIncludeFinished(param)).toBe(expected);
  });
});

describe("parseTaskId", () => {
  it.each([
    { no: 5, note: "正の整数", param: "12", expected: 12 },
    { no: 6, note: "0", param: "0", expected: null },
    { no: 7, note: "先頭が0の数字", param: "01", expected: null },
    { no: 8, note: "数字でない", param: "abc", expected: null },
    { no: 9, note: "小数", param: "1.5", expected: null },
    { no: 10, note: "空の値", param: "", expected: null },
    {
      no: 24,
      note: "正確に表せる最大の整数",
      param: "9007199254740991",
      expected: 9007199254740991,
    },
    {
      no: 25,
      note: "正確に表せる最大の整数 + 1",
      param: "9007199254740992",
      expected: null,
    },
    {
      no: 26,
      note: "64ビットの整数に収まらない",
      param: "99999999999999999999",
      expected: null,
    },
  ])("#$no $note（$param）→ $expected", ({ param, expected }) => {
    expect(parseTaskId(param)).toBe(expected);
  });
});

describe("validateTaskPatch", () => {
  const notObject = "リクエストの形が正しくありません";

  it.each([
    {
      no: 11,
      note: "status だけ",
      body: { status: "IN_PROGRESS" },
      expected: { ok: true, status: "IN_PROGRESS" },
    },
    {
      no: 12,
      note: "status が小文字",
      body: { status: "in_progress" },
      expected: {
        ok: false,
        error:
          "status は NOT_STARTED / IN_PROGRESS / PENDING_CONFIRMATION / FINISHED のどれかで指定してください",
      },
    },
    {
      no: 13,
      note: "status がない",
      body: {},
      expected: { ok: false, error: "status は必須です" },
    },
    {
      no: 14,
      note: "status 以外のキーがある",
      body: { status: "FINISHED", title: "x" },
      expected: {
        ok: false,
        error: "変更できない項目が含まれています：title",
      },
    },
    {
      no: 15,
      note: "status がなく、ほかのキーが複数ある",
      body: { title: "x", kind: "FIX" },
      expected: {
        ok: false,
        error: "変更できない項目が含まれています：title, kind",
      },
    },
    {
      no: 16,
      note: "null",
      body: null,
      expected: { ok: false, error: notObject },
    },
    {
      no: 17,
      note: "配列",
      body: [],
      expected: { ok: false, error: notObject },
    },
    {
      no: 18,
      note: "文字列",
      body: "FINISHED",
      expected: { ok: false, error: notObject },
    },
  ])("#$no $note", ({ body, expected }) => {
    expect(validateTaskPatch(body)).toEqual(expected);
  });
});

describe("resolveCompletedAt", () => {
  const now = new Date("2026-12-04T12:00:00Z");
  const before = new Date("2026-12-01T09:00:00Z"); // 元の完了日時

  it.each<{
    no: number;
    note: string;
    status: TodayTaskStatus;
    completedAt: Date | null;
    nextStatus: TodayTaskStatus;
    expected: Date | null;
  }>([
    {
      no: 19,
      note: "未着手 → 完了：今の日時",
      status: "NOT_STARTED",
      completedAt: null,
      nextStatus: "FINISHED",
      expected: now,
    },
    {
      no: 20,
      note: "完了 → 完了：元の日時のまま",
      status: "FINISHED",
      completedAt: before,
      nextStatus: "FINISHED",
      expected: before,
    },
    {
      no: 21,
      note: "完了（日時なし）→ 完了：null のまま",
      status: "FINISHED",
      completedAt: null,
      nextStatus: "FINISHED",
      expected: null,
    },
    {
      no: 22,
      note: "完了 → 進行中：null に戻す",
      status: "FINISHED",
      completedAt: before,
      nextStatus: "IN_PROGRESS",
      expected: null,
    },
    {
      no: 23,
      note: "未着手 → 進行中：null",
      status: "NOT_STARTED",
      completedAt: null,
      nextStatus: "IN_PROGRESS",
      expected: null,
    },
  ])("#$no $note", ({ status, completedAt, nextStatus, expected }) => {
    expect(
      resolveCompletedAt({ status, completedAt }, nextStatus, now),
    ).toEqual(expected);
  });
});
