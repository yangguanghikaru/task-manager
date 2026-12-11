import { describe, expect, it } from "vitest";
import {
  buildProgressReport,
  extractUrls,
  isProjectInReport,
  reportSince,
  selectReportTasks,
} from "@/lib/progress-report";
import type { TodayTaskStatus } from "@/lib/today-tasks";

describe("extractUrls", () => {
  it.each([
    {
      note: "E1 文の中の URL",
      bodies: ["見て https://a.example/x"],
      expected: ["https://a.example/x"],
    },
    {
      note: "E2 Markdown のリンク",
      bodies: ["[フロー](https://a.example/f)"],
      expected: ["https://a.example/f"],
    },
    {
      note: "E3 URL のすぐ後に日本語",
      bodies: ["https://a.example/xを確認"],
      expected: ["https://a.example/x"],
    },
    {
      note: "E4 最後の句読点",
      bodies: ["https://a.example/x. と https://a.example/y,"],
      expected: ["https://a.example/x", "https://a.example/y"],
    },
    {
      note: "E5 本文をまたぐ重複",
      bodies: ["https://a.example/x", "再掲 https://a.example/x"],
      expected: ["https://a.example/x"],
    },
    {
      note: "E6 1つの本文に複数（順番）",
      bodies: ["https://a.example/2 https://a.example/1"],
      expected: ["https://a.example/2", "https://a.example/1"],
    },
    {
      note: "E7 大文字のスキーム",
      bodies: ["HTTPS://A.example/x"],
      expected: ["HTTPS://A.example/x"],
    },
    {
      note: "E8 http(s) 以外は拾わない",
      bodies: ["javascript:alert(1) ftp://a.example/x"],
      expected: [],
    },
    {
      note: "E10 山かっこ",
      bodies: ["<https://a.example/x>"],
      expected: ["https://a.example/x"],
    },
    {
      note: "E11 クエリと # を残す",
      bodies: ["https://a.example/x?id=1&b=2#c"],
      expected: ["https://a.example/x?id=1&b=2#c"],
    },
  ])("$note", ({ bodies, expected }) => {
    expect(extractUrls(bodies)).toEqual(expected);
  });

  it("E9 URL なし・空の配列", () => {
    expect(extractUrls(["なし"])).toEqual([]);
    expect(extractUrls([])).toEqual([]);
  });
});

describe("buildProgressReport", () => {
  it.each([
    {
      note: "P1 1件、URL なし",
      items: [{ title: "ログイン修正", status: "FINISHED" as const, urls: [] }],
      expected:
        "お疲れ様です。進捗報告です。\n\n1. ログイン修正（完了）\n\nご確認よろしくお願いいたします。",
    },
    {
      note: "P2 2件、状態と URL",
      items: [
        {
          title: "A",
          status: "FINISHED" as const,
          urls: ["https://a.example/1"],
        },
        { title: "B", status: "IN_PROGRESS" as const, urls: [] },
      ],
      expected:
        "お疲れ様です。進捗報告です。\n\n1. A（完了）\n   https://a.example/1\n2. B（進行中）\n\nご確認よろしくお願いいたします。",
    },
    {
      note: "P3 1件に URL が2つ",
      items: [
        {
          title: "A",
          status: "PENDING_CONFIRMATION" as const,
          urls: ["https://a.example/1", "https://a.example/2"],
        },
      ],
      expected:
        "お疲れ様です。進捗報告です。\n\n1. A（確認待ち）\n   https://a.example/1\n   https://a.example/2\n\nご確認よろしくお願いいたします。",
    },
    { note: "P4 空", items: [], expected: "" },
  ])("$note", ({ items, expected }) => {
    expect(buildProgressReport(items)).toBe(expected);
  });
});

describe("reportSince", () => {
  it.each([
    {
      note: "R1 報告したことがある",
      lastReportedAt: "2026-12-10T08:00:00Z",
      now: "2026-12-11T00:41:00Z",
      expected: "2026-12-10T08:00:00Z",
    },
    {
      note: "R2 報告なし、日本時間の朝",
      lastReportedAt: null,
      now: "2026-12-11T00:41:00Z",
      expected: "2026-12-10T15:00:00Z",
    },
    {
      note: "R3 報告なし、日本時間の0時すぎ",
      lastReportedAt: null,
      now: "2026-12-10T16:00:00Z",
      expected: "2026-12-10T15:00:00Z",
    },
    {
      note: "R4 報告なし、日本時間の23:59",
      lastReportedAt: null,
      now: "2026-12-10T14:59:00Z",
      expected: "2026-12-09T15:00:00Z",
    },
  ])("$note", ({ lastReportedAt, now, expected }) => {
    const last = lastReportedAt === null ? null : new Date(lastReportedAt);
    expect(reportSince(last, new Date(now))).toEqual(new Date(expected));
  });
});

describe("selectReportTasks", () => {
  const since = new Date("2026-12-10T15:00:00Z");
  const AFTER = new Date("2026-12-11T01:00:00Z"); // since より後
  const BEFORE = new Date("2026-12-10T10:00:00Z"); // since より前

  // 入力の1件を作る（指定しない項目は、タイトル "T<id>"・未報告・記録なし）
  function task(
    id: number,
    status: TodayTaskStatus,
    records: { body: string; createdAt: Date }[] = [],
    reported = false,
  ) {
    return { id, title: `T${id}`, status, reported, records };
  }

  it("S1 完了・未報告、記録なし", () => {
    expect(selectReportTasks([task(1, "FINISHED")], since)).toEqual([
      { id: 1, title: "T1", status: "FINISHED", urls: [] },
    ]);
  });

  it("S2 完了・報告済み", () => {
    const tasks = [
      task(1, "FINISHED", [{ body: "後", createdAt: AFTER }], true),
    ];
    expect(selectReportTasks(tasks, since)).toEqual([]);
  });

  it("S3 進行中、後に記録", () => {
    const tasks = [
      task(1, "IN_PROGRESS", [
        { body: "https://a.example/1", createdAt: AFTER },
      ]),
    ];
    expect(selectReportTasks(tasks, since)).toEqual([
      {
        id: 1,
        title: "T1",
        status: "IN_PROGRESS",
        urls: ["https://a.example/1"],
      },
    ]);
  });

  it("S4 進行中、前の記録だけ", () => {
    const tasks = [task(1, "IN_PROGRESS", [{ body: "前", createdAt: BEFORE }])];
    expect(selectReportTasks(tasks, since)).toEqual([]);
  });

  it("S5 since ちょうどの記録", () => {
    const tasks = [
      task(1, "IN_PROGRESS", [{ body: "ちょうど", createdAt: since }]),
    ];
    expect(selectReportTasks(tasks, since)).toEqual([]);
  });

  it("S6 未着手・確認待ちも対象", () => {
    const tasks = [
      task(1, "NOT_STARTED", [{ body: "後", createdAt: AFTER }]),
      task(2, "PENDING_CONFIRMATION", [{ body: "後", createdAt: AFTER }]),
    ];
    expect(selectReportTasks(tasks, since).map((t) => t.id)).toEqual([1, 2]);
  });

  it("S7 完了でも URL は後の記録だけ", () => {
    const tasks = [
      task(1, "FINISHED", [
        { body: "https://a.example/old", createdAt: BEFORE },
        { body: "https://a.example/new", createdAt: AFTER },
      ]),
    ];
    expect(selectReportTasks(tasks, since)).toEqual([
      {
        id: 1,
        title: "T1",
        status: "FINISHED",
        urls: ["https://a.example/new"],
      },
    ]);
  });

  it("S8 並び", () => {
    const tasks = [
      task(5, "IN_PROGRESS", [{ body: "後", createdAt: AFTER }]),
      task(3, "FINISHED"),
      task(1, "IN_PROGRESS", [{ body: "後", createdAt: AFTER }]),
      task(4, "FINISHED"),
    ];
    expect(selectReportTasks(tasks, since).map((t) => t.id)).toEqual([
      3, 4, 1, 5,
    ]);
  });

  it("S9 URL は記録の古い順、重複なし", () => {
    const tasks = [
      task(1, "IN_PROGRESS", [
        {
          body: "https://a.example/b https://a.example/a",
          createdAt: new Date("2026-12-11T03:00:00Z"),
        },
        {
          body: "https://a.example/a",
          createdAt: new Date("2026-12-11T02:00:00Z"),
        },
      ]),
    ];
    expect(selectReportTasks(tasks, since)[0].urls).toEqual([
      "https://a.example/a",
      "https://a.example/b",
    ]);
  });

  it("S10 空", () => {
    expect(selectReportTasks([], since)).toEqual([]);
  });

  // 完了から戻したタスク（reported が true のまま）も、後に記録を書けば対象になる
  it("S11 進行中・報告済み、後に記録", () => {
    const tasks = [
      task(
        1,
        "IN_PROGRESS",
        [{ body: "https://a.example/1", createdAt: AFTER }],
        true,
      ),
    ];
    expect(selectReportTasks(tasks, since)).toEqual([
      {
        id: 1,
        title: "T1",
        status: "IN_PROGRESS",
        urls: ["https://a.example/1"],
      },
    ]);
  });
});

describe("isProjectInReport", () => {
  it.each([
    { id: "V1", status: "IN_PROGRESS", taskCount: 0, expected: true },
    { id: "V2", status: "IN_PROGRESS", taskCount: 2, expected: true },
    { id: "V3", status: "FINISHED", taskCount: 0, expected: false },
    { id: "V4", status: "FINISHED", taskCount: 1, expected: true },
  ] as const)("$id $status・$taskCount 件 → $expected", (c) => {
    expect(isProjectInReport(c.status, c.taskCount)).toBe(c.expected);
  });
});
