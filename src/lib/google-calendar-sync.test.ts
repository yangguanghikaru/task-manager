import { describe, expect, it } from "vitest";
import {
  buildEventBody,
  createSerialRunner,
  isSyncTarget,
  planFullSync,
  planTaskSync,
  type EventBody,
  type SyncedEvent,
  type SyncPlan,
  type TaskForSync,
  toSyncedEvent,
} from "@/lib/google-calendar-sync";

// 共通のタスク（違う所だけ上書きする）
const task = (overrides: Partial<TaskForSync> = {}): TaskForSync => ({
  id: 46,
  title: "ESを書く",
  status: "NOT_STARTED",
  dueDate: "2026-12-27",
  projectName: "就活",
  projectCategory: "PERSONAL",
  ...overrides,
});

// 共通のタスクと同じ内容の予定（違う所だけ上書きする）
const event = (
  eventId: string,
  overrides: Partial<Omit<SyncedEvent, "eventId">> = {},
): SyncedEvent => ({
  eventId,
  taskId: "46",
  summary: "ESを書く（就活）",
  startDate: "2026-12-27",
  endDate: "2026-12-28",
  ...overrides,
});

// 共通のタスクの予定の本文（E1）
const BODY_46: EventBody = {
  summary: "ESを書く（就活）",
  start: { date: "2026-12-27" },
  end: { date: "2026-12-28" },
  extendedProperties: { private: { taskId: "46" } },
};

const EMPTY: SyncPlan = { create: [], update: [], delete: [] };

describe("isSyncTarget", () => {
  it.each([
    { no: "S1", note: "個人・未着手・期日あり", input: task(), expected: true },
    {
      no: "S2",
      note: "対応中",
      input: task({ status: "IN_PROGRESS" }),
      expected: true,
    },
    {
      no: "S3",
      note: "確認待ち",
      input: task({ status: "PENDING_CONFIRMATION" }),
      expected: true,
    },
    {
      no: "S4",
      note: "完了",
      input: task({ status: "FINISHED" }),
      expected: false,
    },
    {
      no: "S5",
      note: "期日なし",
      input: task({ dueDate: null }),
      expected: false,
    },
    {
      no: "S6",
      note: "業務のプロジェクト",
      input: task({ projectCategory: "WORK" }),
      expected: false,
    },
  ])("$no: $note", ({ input, expected }) => {
    expect(isSyncTarget(input)).toBe(expected);
  });
});

describe("buildEventBody", () => {
  it("E1: 形", () => {
    expect(buildEventBody(task())).toEqual(BODY_46);
  });

  it("E2: 年をまたぐ", () => {
    expect(buildEventBody(task({ dueDate: "2026-12-31" })).end.date).toBe(
      "2027-01-01",
    );
  });

  it("E3: うるう年", () => {
    expect(buildEventBody(task({ dueDate: "2028-02-28" })).end.date).toBe(
      "2028-02-29",
    );
  });
});

describe("planTaskSync", () => {
  const BODY_46_MOVED: EventBody = {
    ...BODY_46,
    start: { date: "2027-01-05" },
    end: { date: "2027-01-06" },
  };

  it.each<{
    no: string;
    note: string;
    task: TaskForSync | null;
    events: SyncedEvent[];
    expected: SyncPlan;
  }>([
    {
      no: "P1",
      note: "予定がない",
      task: task(),
      events: [],
      expected: { create: [BODY_46], update: [], delete: [] },
    },
    {
      no: "P2",
      note: "同じ内容",
      task: task(),
      events: [event("ev1")],
      expected: EMPTY,
    },
    {
      no: "P3",
      note: "期日を変えた",
      task: task({ dueDate: "2027-01-05" }),
      events: [event("ev1")],
      expected: {
        create: [],
        update: [{ eventId: "ev1", body: BODY_46_MOVED }],
        delete: [],
      },
    },
    {
      no: "P4",
      note: "タイトルを変えた",
      task: task({ title: "ESを仕上げる" }),
      events: [event("ev1")],
      expected: {
        create: [],
        update: [
          {
            eventId: "ev1",
            body: { ...BODY_46, summary: "ESを仕上げる（就活）" },
          },
        ],
        delete: [],
      },
    },
    {
      no: "P5",
      note: "重なり（1つ目は同じ）",
      task: task(),
      events: [event("ev1"), event("ev2")],
      expected: { create: [], update: [], delete: ["ev2"] },
    },
    {
      no: "P6",
      note: "重なり（どちらも古い）",
      task: task({ dueDate: "2027-01-05" }),
      events: [event("ev1"), event("ev2")],
      expected: {
        create: [],
        update: [{ eventId: "ev1", body: BODY_46_MOVED }],
        delete: ["ev2"],
      },
    },
    {
      no: "P7",
      note: "完了にした",
      task: task({ status: "FINISHED" }),
      events: [event("ev1")],
      expected: { create: [], update: [], delete: ["ev1"] },
    },
    {
      no: "P8",
      note: "削除した",
      task: null,
      events: [event("ev1"), event("ev2")],
      expected: { create: [], update: [], delete: ["ev1", "ev2"] },
    },
    {
      no: "P9",
      note: "対象外で予定もない",
      task: task({ status: "FINISHED" }),
      events: [],
      expected: EMPTY,
    },
    {
      no: "P10",
      note: "別のタスクの予定は触らない",
      task: task(),
      events: [event("ev1"), event("ev9", { taskId: "47" })],
      expected: EMPTY,
    },
  ])("$no: $note", ({ task, events, expected }) => {
    expect(planTaskSync(46, task, events)).toEqual(expected);
  });
});

describe("planFullSync", () => {
  it("F1: 作る・そのまま・消す", () => {
    const tasks = [
      task({ id: 46 }),
      task({ id: 47 }),
      task({ id: 48, status: "FINISHED" }),
    ];
    const events = [
      event("ev47", { taskId: "47" }),
      event("ev48", { taskId: "48" }),
    ];
    expect(planFullSync(tasks, events)).toEqual({
      create: [BODY_46],
      update: [],
      delete: ["ev48"],
    });
  });

  it("F2: 削除したタスクの予定", () => {
    expect(planFullSync([], [event("ev99", { taskId: "99" })])).toEqual({
      create: [],
      update: [],
      delete: ["ev99"],
    });
  });

  it("F3: アプリが作っていない予定", () => {
    expect(planFullSync([], [event("evX", { taskId: null })])).toEqual(EMPTY);
  });

  it("F4: 空", () => {
    expect(planFullSync([], [])).toEqual(EMPTY);
  });

  it("F5: create の順", () => {
    const plan = planFullSync([task({ id: 50 }), task({ id: 46 })], []);
    expect(
      plan.create.map((body) => body.extendedProperties.private.taskId),
    ).toEqual(["46", "50"]);
  });
});

describe("toSyncedEvent", () => {
  it("X1: アプリが作った予定", () => {
    expect(
      toSyncedEvent({
        id: "ev1",
        summary: "ESを書く（就活）",
        start: { date: "2026-12-27" },
        end: { date: "2026-12-28" },
        extendedProperties: { private: { taskId: "46" } },
      }),
    ).toEqual({
      eventId: "ev1",
      taskId: "46",
      summary: "ESを書く（就活）",
      startDate: "2026-12-27",
      endDate: "2026-12-28",
    });
  });

  it("X2: 隠し項目がない", () => {
    expect(
      toSyncedEvent({
        id: "evX",
        summary: "手で足した予定",
        start: { date: "2026-12-27" },
        end: { date: "2026-12-28" },
      })?.taskId,
    ).toBeNull();
  });

  it("X3: 時刻つきの予定", () => {
    const event = toSyncedEvent({
      id: "ev2",
      summary: "会議",
      start: { dateTime: "2026-12-27T10:00:00+09:00" },
      end: { dateTime: "2026-12-27T11:00:00+09:00" },
      extendedProperties: { private: { taskId: "47" } },
    });
    expect(event?.startDate).toBeNull();
    expect(event?.endDate).toBeNull();
    expect(event?.taskId).toBe("47");
  });

  it("X4: id がない", () => {
    expect(toSyncedEvent({ summary: "x" })).toBeNull();
  });
});

describe("createSerialRunner", () => {
  const sleep = (ms: number) =>
    new Promise<void>((resolve) => setTimeout(resolve, ms));

  it("R1: 1本ずつ流れる", async () => {
    const run = createSerialRunner();
    const log: string[] = [];
    const a = run(async () => {
      log.push("A 始まり");
      await sleep(20);
      log.push("A 終わり");
    });
    const b = run(async () => {
      log.push("B 始まり");
      log.push("B 終わり");
    });
    await Promise.all([a, b]);
    expect(log).toEqual(["A 始まり", "A 終わり", "B 始まり", "B 終わり"]);
  });

  it("R2: 失敗しても次が流れる", async () => {
    const run = createSerialRunner();
    const a = run(async () => {
      throw new Error("A の失敗");
    });
    const b = run(async () => "B の結果");
    await expect(a).rejects.toThrow("A の失敗");
    await expect(b).resolves.toBe("B の結果");
  });
});
