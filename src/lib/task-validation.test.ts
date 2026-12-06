import { describe, expect, it } from "vitest";
import {
  checkFixOf,
  isFollowUpDateAllowed,
  isValidDelegatedTaskDates,
  parseFixOfId,
  parseIncludeFinished,
  parseTaskId,
  resolveCompletedAt,
  validateTaskCreateInput,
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

describe("parseFixOfId", () => {
  it.each([
    { no: 27, note: "未指定", value: undefined, expected: null },
    { no: 28, note: "null", value: null, expected: null },
    { no: 29, note: "正の整数", value: 5, expected: 5 },
    { no: 30, note: "小数", value: 1.5, expected: undefined },
    { no: 31, note: "文字列の数字", value: "5", expected: undefined },
    { no: 32, note: "数でない値", value: true, expected: undefined },
    {
      no: 33,
      note: "正確に表せる最大の整数",
      value: 9007199254740991,
      expected: 9007199254740991,
    },
    {
      no: 34,
      note: "正確に表せる最大の整数 + 1",
      value: 9007199254740992,
      expected: undefined,
    },
    { no: 35, note: "0", value: 0, expected: undefined },
    { no: 36, note: "負の整数", value: -1, expected: undefined },
  ])("#$no $note（$value）→ $expected", ({ value, expected }) => {
    expect(parseFixOfId(value)).toBe(expected);
  });
});

describe("checkFixOf", () => {
  const PROJECT = 1;
  const OTHER_PROJECT = 2;

  it.each([
    {
      no: 37,
      note: "修正で、同じプロジェクト：指定できる",
      kind: "FIX",
      fixOfProjectId: PROJECT,
      expected: null,
    },
    {
      no: 38,
      note: "修正で、別のプロジェクト",
      kind: "FIX",
      fixOfProjectId: OTHER_PROJECT,
      expected: "修正元タスクは、同じプロジェクトのタスクを指定してください",
    },
    {
      no: 39,
      note: "修正で、修正元が存在しない",
      kind: "FIX",
      fixOfProjectId: null,
      expected: "指定された修正元タスクが存在しません",
    },
    {
      no: 40,
      note: "新規",
      kind: "NEW",
      fixOfProjectId: PROJECT,
      expected: "修正元タスクは、種類が修正のときだけ指定できます",
    },
    {
      no: 41,
      note: "調査",
      kind: "RESEARCH",
      fixOfProjectId: PROJECT,
      expected: "修正元タスクは、種類が修正のときだけ指定できます",
    },
    {
      no: 42,
      note: "新規で、修正元も存在しない：種類のエラーを先に返す",
      kind: "NEW",
      fixOfProjectId: null,
      expected: "修正元タスクは、種類が修正のときだけ指定できます",
    },
  ] as const)("#$no $note", ({ kind, fixOfProjectId, expected }) => {
    expect(checkFixOf({ kind, projectId: PROJECT, fixOfProjectId })).toBe(
      expected,
    );
  });
});

describe("validateTaskCreateInput", () => {
  const base = { title: "T", projectId: 1 };
  // 省略した項目の初期値
  const defaults = {
    title: "T",
    projectId: 1,
    assigneeId: null,
    requesterId: null,
    kind: "NEW",
    fixOfId: null,
    requestedDate: null,
    dueDate: null,
    followUpDate: null,
    sourceUrl: null,
  };

  const SHAPE_ERROR = "リクエストの形が正しくありません";
  const TITLE_ERROR = "title は必須です";
  const PROJECT_ERROR = "projectId は整数で指定してください";
  const ASSIGNEE_ERROR = "assigneeId は整数で指定してください";
  const REQUESTER_ERROR = "requesterId は整数で指定してください";
  const KIND_ERROR = "kind は NEW / FIX / RESEARCH のどれかで指定してください";
  const FIX_OF_ERROR = "fixOfId は正の整数で指定してください";
  const DATE_ERROR =
    "日付は YYYY-MM-DD の形式で、2000年以降の実在する日付を指定してください";
  const SOURCE_URL_ERROR = "sourceUrl は文字列で指定してください";

  it.each([
    { no: 43, note: "最小の入力（初期値が入る）", body: base, data: defaults },
    {
      no: 44,
      note: "すべての項目（title と sourceUrl は trim する）",
      body: {
        title: "  Fix A  ",
        projectId: 1,
        assigneeId: 2,
        requesterId: 3,
        kind: "FIX",
        fixOfId: 22,
        requestedDate: "2026-12-01",
        dueDate: "2026-12-10",
        followUpDate: "2026-12-05",
        sourceUrl: " https://example.com ",
      },
      data: {
        title: "Fix A",
        projectId: 1,
        assigneeId: 2,
        requesterId: 3,
        kind: "FIX",
        fixOfId: 22,
        requestedDate: "2026-12-01",
        dueDate: "2026-12-10",
        followUpDate: "2026-12-05",
        sourceUrl: "https://example.com",
      },
    },
    {
      no: 45,
      note: "null を送れる項目",
      body: {
        ...base,
        requesterId: null,
        fixOfId: null,
        requestedDate: null,
        dueDate: null,
        followUpDate: null,
        sourceUrl: null,
      },
      data: defaults,
    },
    {
      no: 46,
      note: "空白だけの sourceUrl は null",
      body: { ...base, sourceUrl: "   " },
      data: defaults,
    },
    {
      no: 47,
      note: "知らないキーは無視する",
      body: { ...base, foo: 1 },
      data: defaults,
    },
    {
      no: 48,
      note: "種類と修正元の組み合わせは見ない（route の checkFixOf が見る）",
      body: { ...base, kind: "NEW", fixOfId: 22 },
      data: { ...defaults, fixOfId: 22 },
    },
  ])("#$no $note", ({ body, data }) => {
    expect(validateTaskCreateInput(body)).toEqual({ ok: true, data });
  });

  it.each([
    {
      no: 49,
      note: "title がない",
      body: { projectId: 1 },
      error: TITLE_ERROR,
    },
    {
      no: 50,
      note: "title が空白だけ",
      body: { ...base, title: "   " },
      error: TITLE_ERROR,
    },
    {
      no: 51,
      note: "title が文字列でない",
      body: { ...base, title: 1 },
      error: TITLE_ERROR,
    },
    { no: 52, note: "body が配列", body: [], error: SHAPE_ERROR },
    {
      no: 53,
      note: "projectId がない",
      body: { title: "T" },
      error: PROJECT_ERROR,
    },
    {
      no: 54,
      note: "projectId が文字列の数字",
      body: { ...base, projectId: "1" },
      error: PROJECT_ERROR,
    },
    {
      no: 55,
      note: "projectId が小数",
      body: { ...base, projectId: 1.5 },
      error: PROJECT_ERROR,
    },
    {
      no: 56,
      note: "assigneeId が null（requesterId と違い、受け付けない）",
      body: { ...base, assigneeId: null },
      error: ASSIGNEE_ERROR,
    },
    {
      no: 57,
      note: "assigneeId が文字列の数字",
      body: { ...base, assigneeId: "2" },
      error: ASSIGNEE_ERROR,
    },
    {
      no: 58,
      note: "requesterId が小数",
      body: { ...base, requesterId: 1.5 },
      error: REQUESTER_ERROR,
    },
    {
      no: 59,
      note: "kind が null",
      body: { ...base, kind: null },
      error: KIND_ERROR,
    },
    {
      no: 60,
      note: "kind が小文字",
      body: { ...base, kind: "fix" },
      error: KIND_ERROR,
    },
    {
      no: 61,
      note: "fixOfId が 0",
      body: { ...base, fixOfId: 0 },
      error: FIX_OF_ERROR,
    },
    {
      no: 62,
      note: "requestedDate が実在しない日",
      body: { ...base, requestedDate: "2026-02-30" },
      error: DATE_ERROR,
    },
    {
      no: 63,
      note: "dueDate の形式が違う",
      body: { ...base, dueDate: "2026/12/06" },
      error: DATE_ERROR,
    },
    {
      no: 64,
      note: "followUpDate が下限より前",
      body: { ...base, followUpDate: "1999-12-31" },
      error: DATE_ERROR,
    },
    {
      no: 65,
      note: "sourceUrl が文字列でない",
      body: { ...base, sourceUrl: 1 },
      error: SOURCE_URL_ERROR,
    },
    {
      no: 66,
      note: "最初のエラーを返す（title と projectId が不正）",
      body: { title: "", projectId: "x" },
      error: TITLE_ERROR,
    },
    {
      no: 67,
      note: "順番：kind は日付より先",
      body: { ...base, kind: "BAD", dueDate: "bad" },
      error: KIND_ERROR,
    },
    { no: 68, note: "body が null", body: null, error: SHAPE_ERROR },
  ])("#$no $note", ({ body, error }) => {
    expect(validateTaskCreateInput(body)).toEqual({ ok: false, error });
  });
});
