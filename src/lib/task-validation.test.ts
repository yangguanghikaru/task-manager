import { describe, expect, it } from "vitest";
import {
  checkFixOf,
  checkTaskUpdate,
  isFollowUpDateAllowed,
  isValidDelegatedTaskDates,
  parseFixOfId,
  parseIncludeFinished,
  parseTaskId,
  resolveCompletedAt,
  resolveReported,
  validateTaskCreateInput,
  validateTaskUpdateInput,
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

describe("resolveReported", () => {
  it.each<{
    no: number;
    note: string;
    status: TodayTaskStatus;
    reported: boolean;
    nextStatus: TodayTaskStatus;
    expected: boolean;
  }>([
    {
      no: 1,
      note: "完了から戻すと未報告",
      status: "FINISHED",
      reported: true,
      nextStatus: "IN_PROGRESS",
      expected: false,
    },
    {
      no: 2,
      note: "完了のまま（ほかの項目の編集）は、はいのまま",
      status: "FINISHED",
      reported: true,
      nextStatus: "FINISHED",
      expected: true,
    },
    {
      no: 3,
      note: "完了のまま、いいえのまま",
      status: "FINISHED",
      reported: false,
      nextStatus: "FINISHED",
      expected: false,
    },
    {
      no: 4,
      note: "直す前のデータ（戻したのに true）を完了にすると未報告",
      status: "IN_PROGRESS",
      reported: true,
      nextStatus: "FINISHED",
      expected: false,
    },
    {
      no: 5,
      note: "完了以外どうしの変更",
      status: "NOT_STARTED",
      reported: false,
      nextStatus: "IN_PROGRESS",
      expected: false,
    },
  ])("#$no $note", ({ status, reported, nextStatus, expected }) => {
    expect(resolveReported({ status, reported }, nextStatus)).toBe(expected);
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
  const TITLE_ERROR = "タイトルは必須です";
  const PROJECT_ERROR = "projectId は正の整数で指定してください";
  const ASSIGNEE_ERROR = "assigneeId は正の整数で指定してください";
  const REQUESTER_ERROR = "requesterId は正の整数で指定してください";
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
    {
      no: 121,
      note: "安全な最大値は通る",
      body: { ...base, requesterId: 9007199254740991 },
      data: { ...defaults, requesterId: 9007199254740991 },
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
    {
      no: 117,
      note: "安全な範囲を超える数",
      // JSON で送られた大きな数が、正確に表せない値（1e20）になる場合。精度が落ちる数をそのまま書く
      body: { ...base, projectId: 99999999999999999999 },
      error: PROJECT_ERROR,
    },
    {
      no: 118,
      note: "0",
      body: { ...base, projectId: 0 },
      error: PROJECT_ERROR,
    },
    {
      no: 119,
      note: "負の数",
      body: { ...base, assigneeId: -1 },
      error: ASSIGNEE_ERROR,
    },
    {
      no: 120,
      note: "2の53乗",
      body: { ...base, requesterId: 9007199254740992 },
      error: REQUESTER_ERROR,
    },
  ])("#$no $note", ({ body, error }) => {
    expect(validateTaskCreateInput(body)).toEqual({ ok: false, error });
  });
});

describe("validateTaskUpdateInput", () => {
  const SHAPE_ERROR = "リクエストの形が正しくありません";
  const STATUS_ERROR =
    "status は NOT_STARTED / IN_PROGRESS / PENDING_CONFIRMATION / FINISHED のどれかで指定してください";
  const DATE_ERROR =
    "日付は YYYY-MM-DD の形式で、2000年以降の実在する日付を指定してください";

  it.each([
    {
      no: 69,
      note: "status だけ（S2 の TaskStatusSelect と同じ送り方）",
      body: { status: "IN_PROGRESS" },
      data: { status: "IN_PROGRESS" },
    },
    {
      no: 70,
      note: "title だけ（ほかのキーは入らない＝初期値を入れない）",
      body: { title: "  New  " },
      data: { title: "New" },
    },
    {
      no: 71,
      note: "変えられるキーすべて",
      body: {
        title: " Fix A ",
        projectId: 1,
        assigneeId: 2,
        requesterId: 3,
        kind: "FIX",
        fixOfId: 22,
        requestedDate: "2026-12-01",
        dueDate: "2026-12-10",
        followUpDate: "2026-12-05",
        sourceUrl: " https://example.com ",
        status: "FINISHED",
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
        status: "FINISHED",
      },
    },
    {
      no: 72,
      note: "null で空にできる項目",
      body: {
        requesterId: null,
        fixOfId: null,
        requestedDate: null,
        dueDate: null,
        followUpDate: null,
        sourceUrl: null,
      },
      data: {
        requesterId: null,
        fixOfId: null,
        requestedDate: null,
        dueDate: null,
        followUpDate: null,
        sourceUrl: null,
      },
    },
    {
      no: 73,
      note: "空白だけの sourceUrl は null",
      body: { sourceUrl: "   " },
      data: { sourceUrl: null },
    },
  ])("#$no $note", ({ body, data }) => {
    expect(validateTaskUpdateInput(body)).toEqual({ ok: true, data });
  });

  it.each([
    {
      no: 74,
      note: "キーが1つもない",
      body: {},
      error: "変更する項目がありません",
    },
    {
      no: 75,
      note: "報告済み（reported）は変えられない",
      body: { reported: true },
      error: "変更できない項目が含まれています：reported",
    },
    {
      no: 76,
      note: "知らないキーが複数",
      body: { foo: 1, bar: 2 },
      error: "変更できない項目が含まれています：foo, bar",
    },
    {
      no: 77,
      note: "知らないキーは、値の判定より先",
      body: { title: "", foo: 1 },
      error: "変更できない項目が含まれています：foo",
    },
    { no: 78, note: "body が null", body: null, error: SHAPE_ERROR },
    { no: 79, note: "body が配列", body: [], error: SHAPE_ERROR },
    { no: 80, note: "body が文字列", body: "x", error: SHAPE_ERROR },
    {
      no: 81,
      note: "title を空にする",
      body: { title: "" },
      error: "タイトルは必須です",
    },
    {
      no: 82,
      note: "title を null にする",
      body: { title: null },
      error: "タイトルは必須です",
    },
    {
      no: 83,
      note: "projectId を null にする",
      body: { projectId: null },
      error: "projectId は正の整数で指定してください",
    },
    {
      no: 84,
      note: "assigneeId を null にする",
      body: { assigneeId: null },
      error: "assigneeId は正の整数で指定してください",
    },
    {
      no: 85,
      note: "requesterId が文字列の数字",
      body: { requesterId: "2" },
      error: "requesterId は正の整数で指定してください",
    },
    {
      no: 86,
      note: "kind を null にする",
      body: { kind: null },
      error: "kind は NEW / FIX / RESEARCH のどれかで指定してください",
    },
    {
      no: 87,
      note: "fixOfId が 0",
      body: { fixOfId: 0 },
      error: "fixOfId は正の整数で指定してください",
    },
    {
      no: 88,
      note: "dueDate が実在しない日",
      body: { dueDate: "2026-02-30" },
      error: DATE_ERROR,
    },
    {
      no: 89,
      note: "sourceUrl が文字列でない",
      body: { sourceUrl: 1 },
      error: "sourceUrl は文字列で指定してください",
    },
    {
      no: 90,
      note: "status を null にする",
      body: { status: null },
      error: STATUS_ERROR,
    },
    {
      no: 91,
      note: "status が小文字",
      body: { status: "in_progress" },
      error: STATUS_ERROR,
    },
    {
      no: 92,
      note: "順番：title は status より先",
      body: { title: "", status: "x" },
      error: "タイトルは必須です",
    },
    {
      no: 122,
      note: "編集でも同じ",
      body: { projectId: 0 },
      error: "projectId は正の整数で指定してください",
    },
  ])("#$no $note", ({ body, error }) => {
    expect(validateTaskUpdateInput(body)).toEqual({ ok: false, error });
  });
});

describe("checkTaskUpdate", () => {
  const TASK_ID = 5;
  // 今の値（違うときだけ、各ケースで上書きする）
  const current = {
    projectId: 1,
    kind: "FIX",
    fixOfId: 10,
    assigneeId: ME,
    dueDate: null,
    followUpDate: null,
    status: "IN_PROGRESS",
  } as const;

  const KIND_ERROR = "修正元タスクは、種類が修正のときだけ指定できます";
  const SELF_ERROR = "修正元タスクに、このタスク自身は指定できません";
  const MISSING_ERROR = "指定された修正元タスクが存在しません";
  const PROJECT_ERROR =
    "修正元タスクは、同じプロジェクトのタスクを指定してください";
  const FINISHED_PROJECT_ERROR =
    "終了したプロジェクトのタスクは、完了以外にできません";
  const SELF_FOLLOW_UP_ERROR =
    "担当者が自分のタスクには、確認日を入力できません";
  const DELEGATED_ERROR =
    "担当者が自分以外のときは、確認日か期日のどちらかを入力してください";

  type Case = {
    no: number;
    note: string;
    currentDiff?: Partial<Parameters<typeof checkTaskUpdate>[0]["current"]>;
    patch: Parameters<typeof checkTaskUpdate>[0]["patch"];
    nextProjectFinished?: boolean;
    fixOfProjectId?: number | null;
    expected: string | null;
  };

  it.each<Case>([
    { no: 93, note: "title だけ", patch: { title: "T" }, expected: null },
    {
      no: 94,
      note: "修正元を変える",
      patch: { fixOfId: 11 },
      expected: null,
    },
    {
      no: 95,
      note: "種類が修正でないのに、修正元を指定する",
      currentDiff: { kind: "NEW" },
      patch: { fixOfId: 11 },
      expected: KIND_ERROR,
    },
    {
      no: 96,
      note: "変更後の種類で判定する（新規に変えて、修正元を指定）",
      patch: { kind: "NEW", fixOfId: 11 },
      expected: KIND_ERROR,
    },
    {
      no: 97,
      note: "修正に変えて、修正元を指定する",
      currentDiff: { kind: "NEW", fixOfId: null },
      patch: { kind: "FIX", fixOfId: 11 },
      expected: null,
    },
    {
      no: 98,
      note: "種類だけを修正以外に変える（修正元は残す）",
      patch: { kind: "NEW" },
      expected: null,
    },
    {
      no: 99,
      note: "このタスク自身を修正元にする",
      patch: { fixOfId: TASK_ID },
      expected: SELF_ERROR,
    },
    {
      no: 100,
      note: "修正元が存在しない",
      patch: { fixOfId: 99 },
      fixOfProjectId: null,
      expected: MISSING_ERROR,
    },
    {
      no: 101,
      note: "修正元が別のプロジェクト",
      patch: { fixOfId: 11 },
      fixOfProjectId: 2,
      expected: PROJECT_ERROR,
    },
    {
      no: 102,
      note: "修正元を送らずにプロジェクトだけ変え、今の修正元が別のプロジェクトになる",
      patch: { projectId: 2 },
      fixOfProjectId: 1,
      expected: PROJECT_ERROR,
    },
    {
      no: 103,
      note: "プロジェクトを変え、修正元を空にする",
      patch: { projectId: 2, fixOfId: null },
      expected: null,
    },
    {
      no: 104,
      note: "プロジェクトを変え、そのプロジェクトの修正元を指定する",
      patch: { projectId: 2, fixOfId: 12 },
      fixOfProjectId: 2,
      expected: null,
    },
    {
      no: 105,
      note: "種類が修正でなくても、残っている修正元は調べる",
      currentDiff: { kind: "NEW" },
      patch: { projectId: 2 },
      fixOfProjectId: 1,
      expected: PROJECT_ERROR,
    },
    {
      no: 106,
      note: "修正元を空にするのは、種類に関係なくできる",
      currentDiff: { kind: "NEW" },
      patch: { fixOfId: null },
      expected: null,
    },
    {
      no: 107,
      note: "終了したプロジェクトへ、完了以外のまま移す",
      patch: { projectId: 3, fixOfId: null },
      nextProjectFinished: true,
      expected: FINISHED_PROJECT_ERROR,
    },
    {
      no: 108,
      note: "終了したプロジェクトへ、完了にして移す",
      patch: { projectId: 3, fixOfId: null, status: "FINISHED" },
      nextProjectFinished: true,
      expected: null,
    },
    {
      no: 109,
      note: "終了したプロジェクトの完了タスクを、完了以外に戻す",
      currentDiff: { status: "FINISHED" },
      patch: { status: "IN_PROGRESS" },
      nextProjectFinished: true,
      expected: FINISHED_PROJECT_ERROR,
    },
    {
      no: 110,
      note: "終了の規則は、projectId か status を送ったときだけ調べる",
      patch: { title: "T" },
      nextProjectFinished: true,
      expected: null,
    },
    {
      no: 111,
      note: "担当者が自分のタスクに、確認日を入れる",
      patch: { followUpDate: "2026-12-20" },
      expected: SELF_FOLLOW_UP_ERROR,
    },
    {
      no: 112,
      note: "確認日がある他人のタスクを、自分に戻す（確認日はそのまま）",
      currentDiff: { assigneeId: OTHER, followUpDate: "2026-12-20" },
      patch: { assigneeId: ME },
      expected: SELF_FOLLOW_UP_ERROR,
    },
    {
      no: 113,
      note: "他人に振るのに、確認日も期日もない",
      patch: { assigneeId: OTHER },
      expected: DELEGATED_ERROR,
    },
    {
      no: 114,
      note: "他人に振って、期日を入れる",
      patch: { assigneeId: OTHER, dueDate: "2026-12-20" },
      expected: null,
    },
    {
      no: 115,
      note: "他人のタスクの期日を空にする（確認日もない）",
      currentDiff: { assigneeId: OTHER, dueDate: "2026-12-20" },
      patch: { dueDate: null },
      expected: DELEGATED_ERROR,
    },
    {
      no: 116,
      note: "順番：修正元は確認日より先",
      patch: { fixOfId: 11, followUpDate: "2026-12-20" },
      fixOfProjectId: 2,
      expected: PROJECT_ERROR,
    },
  ])(
    "#$no $note",
    ({
      currentDiff,
      patch,
      nextProjectFinished = false,
      fixOfProjectId = 1,
      expected,
    }) => {
      expect(
        checkTaskUpdate({
          taskId: TASK_ID,
          current: { ...current, ...currentDiff },
          patch,
          meId: ME,
          nextProjectFinished,
          fixOfProjectId,
        }),
      ).toBe(expected);
    },
  );
});
