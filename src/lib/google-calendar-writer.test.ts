import { beforeEach, describe, expect, it, vi } from "vitest";

// 本物の DB と Google には触れない。writer が使う3つのモジュールを、丸ごと差し替える
const mocks = vi.hoisted(() => ({
  findAccount: vi.fn(),
  updateAccount: vi.fn(),
  findTask: vi.fn(),
  findTasks: vi.fn(),
  listEvents: vi.fn(),
  insertEvent: vi.fn(),
  updateEvent: vi.fn(),
  deleteEvent: vi.fn(),
  openGoogleSession: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    googleAccount: {
      findUnique: mocks.findAccount,
      updateMany: mocks.updateAccount,
    },
    task: { findUnique: mocks.findTask, findMany: mocks.findTasks },
  },
}));
vi.mock("@/lib/google-client", () => ({
  listEvents: mocks.listEvents,
  insertEvent: mocks.insertEvent,
  updateEvent: mocks.updateEvent,
  deleteEvent: mocks.deleteEvent,
}));
vi.mock("@/lib/google-session", () => ({
  openGoogleSession: mocks.openGoogleSession,
}));

import { syncTask } from "@/lib/google-calendar-writer";

const TOKEN = "dummy-token";
const CALENDAR_ID = "dummy-calendar";
const OLD_ERROR = "Google カレンダーへの同期に失敗しました（status 500）";
const OLD_SYNC_AT = new Date("2026-12-01T00:00:00Z");

const makeTask = (id: number, title: string) => ({
  id,
  title,
  status: "NOT_STARTED",
  dueDate: "2026-12-25",
  project: { name: "サンプル個人", category: "PERSONAL" },
});
const TASK_A = makeTask(1, "サンプルA");
const TASK_B = makeTask(2, "サンプルB");
const TASKS = [TASK_A, TASK_B];

// GoogleAccount の行の代わり。updateMany で書き換わる
let account: { lastSyncAt: Date; lastSyncError: string | null };

// 作った予定の、タスクの id
const createdTaskIds = () =>
  mocks.insertEvent.mock.calls.map(
    ([, , body]) => body.extendedProperties.private.taskId,
  );

beforeEach(() => {
  vi.resetAllMocks();
  account = { lastSyncAt: OLD_SYNC_AT, lastSyncError: null };
  mocks.findAccount.mockImplementation(async () => ({ ...account }));
  mocks.updateAccount.mockImplementation(async ({ data }) => {
    Object.assign(account, data);
    return { count: 1 };
  });
  mocks.findTask.mockImplementation(
    async ({ where }) => TASKS.find((t) => t.id === where.id) ?? null,
  );
  mocks.findTasks.mockResolvedValue(TASKS);
  mocks.listEvents.mockResolvedValue({ ok: true, items: [] });
  mocks.insertEvent.mockResolvedValue({ status: 200, json: {} });
  mocks.openGoogleSession.mockResolvedValue({
    kind: "ready",
    accessToken: TOKEN,
    calendarId: CALENDAR_ID,
  });
});

describe("syncTask", () => {
  it("W1 前の失敗がなければ、そのタスクだけを同期して成功を記録する", async () => {
    await syncTask(TASK_A.id);

    expect(mocks.listEvents.mock.calls).toEqual([[TOKEN, CALENDAR_ID, "1"]]);
    expect(createdTaskIds()).toEqual(["1"]);
    expect(account.lastSyncError).toBeNull();
    expect(account.lastSyncAt).not.toEqual(OLD_SYNC_AT);
  });

  it("W2 予定の作成が 503 なら、lastSyncError に status を書く", async () => {
    mocks.insertEvent.mockResolvedValue({ status: 503, json: null });

    await syncTask(TASK_A.id);

    expect(account.lastSyncError).toContain("status 503");
  });

  it("W3 前の失敗が残っていれば、全件を合わせ直して、成功したら失敗を消す", async () => {
    account.lastSyncError = OLD_ERROR;

    await syncTask(TASK_B.id);

    expect(mocks.listEvents.mock.calls).toEqual([
      [TOKEN, CALENDAR_ID, undefined],
    ]);
    expect(createdTaskIds()).toEqual(["1", "2"]);
    expect(account.lastSyncError).toBeNull();
  });

  it("W4 前の失敗が残っていて、別のタスク（A）の予定の作成が 503 なら、失敗を残す", async () => {
    account.lastSyncError = OLD_ERROR;
    // A の予定の作成だけが失敗する（B の作成は成功する）
    mocks.insertEvent.mockImplementation(async (_token, _calendarId, body) =>
      body.extendedProperties.private.taskId === String(TASK_A.id)
        ? { status: 503, json: null }
        : { status: 200, json: {} },
    );

    await syncTask(TASK_B.id);

    expect(account.lastSyncError).not.toBeNull();
    expect(account.lastSyncAt).toEqual(OLD_SYNC_AT);
  });

  it("W5 連携していなければ、Google を呼ばず、DB にも書かない", async () => {
    mocks.openGoogleSession.mockResolvedValue({ kind: "not_connected" });

    await syncTask(TASK_A.id);

    expect(mocks.listEvents).not.toHaveBeenCalled();
    expect(mocks.insertEvent).not.toHaveBeenCalled();
    expect(mocks.updateEvent).not.toHaveBeenCalled();
    expect(mocks.deleteEvent).not.toHaveBeenCalled();
    expect(mocks.updateAccount).not.toHaveBeenCalled();
  });
});
