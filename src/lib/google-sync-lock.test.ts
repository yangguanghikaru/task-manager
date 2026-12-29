import { beforeEach, describe, expect, it, vi } from "vitest";

// 本物の DB には触れない。GoogleAccount の1行の代わりを、updateMany の条件どおりに書き換える
const mocks = vi.hoisted(() => ({ updateAccount: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { googleAccount: { updateMany: mocks.updateAccount } },
}));

import {
  acquireSyncLock,
  releaseSyncLock,
  withSyncLock,
} from "@/lib/google-sync-lock";

const START = new Date("2026-12-29T00:00:00Z");
const after = (ms: number) => new Date(START.getTime() + ms);
const MINUTE = 60_000;
const OTHER = "other-owner";

let row: { syncLockOwner: string | null; syncLockUntil: Date | null };

type Condition = {
  syncLockOwner?: string;
  syncLockUntil?: null | { lt: Date };
  OR?: Condition[];
};
function matches(where: Condition): boolean {
  if (where.OR !== undefined && !where.OR.some(matches)) return false;
  if (
    where.syncLockOwner !== undefined &&
    where.syncLockOwner !== row.syncLockOwner
  ) {
    return false;
  }
  if (where.syncLockUntil === undefined) return true;
  if (where.syncLockUntil === null) return row.syncLockUntil === null;
  return (
    row.syncLockUntil !== null && row.syncLockUntil < where.syncLockUntil.lt
  );
}

// 本当には待たず、時刻だけを進める。onSleep は、待っている間に起きること
function fakeClock(onSleep: () => void = () => {}) {
  let now = START;
  return {
    now: () => now,
    sleep: vi.fn(async (ms: number) => {
      now = new Date(now.getTime() + ms);
      onSleep();
    }),
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  row = { syncLockOwner: null, syncLockUntil: null };
  mocks.updateAccount.mockImplementation(async ({ where, data }) => {
    if (where.id !== 1 || !matches(where)) return { count: 0 };
    Object.assign(row, data);
    return { count: 1 };
  });
});

describe("Google への同期のロック", () => {
  it("K1 空いていれば、1回で取れる。期限は5分後", async () => {
    const clock = fakeClock();

    const owner = await acquireSyncLock(20_000, clock);

    expect(owner).not.toBeNull();
    expect(row).toEqual({
      syncLockOwner: owner,
      syncLockUntil: after(5 * MINUTE),
    });
    expect(mocks.updateAccount).toHaveBeenCalledTimes(1);
    expect(clock.sleep).not.toHaveBeenCalled();
  });

  it("K2 ほかの処理が持っていて、待っている間に返したら、そのあとに取れる", async () => {
    row = { syncLockOwner: OTHER, syncLockUntil: after(5 * MINUTE) };
    let slept = 0;
    const clock = fakeClock(() => {
      slept += 1;
      if (slept === 3) row = { syncLockOwner: null, syncLockUntil: null };
    });

    const owner = await acquireSyncLock(20_000, clock);

    expect(owner).not.toBeNull();
    expect(row.syncLockOwner).toBe(owner);
    expect(clock.sleep.mock.calls).toEqual([[1_000], [1_000], [1_000]]);
  });

  it("K3 ほかの処理が持ったままなら、決めた時間まで試して、取れなかったと返す", async () => {
    row = { syncLockOwner: OTHER, syncLockUntil: after(5 * MINUTE) };
    const clock = fakeClock();

    expect(await acquireSyncLock(20_000, clock)).toBeNull();

    expect(clock.now()).toEqual(after(20_000));
    expect(mocks.updateAccount).toHaveBeenCalledTimes(21);
    expect(row.syncLockOwner).toBe(OTHER);
  });

  it("K4 期限が過ぎたロックは、1回で取れる", async () => {
    row = { syncLockOwner: OTHER, syncLockUntil: after(-1) };
    const clock = fakeClock();

    const owner = await acquireSyncLock(20_000, clock);

    expect(owner).not.toBeNull();
    expect(row.syncLockOwner).toBe(owner);
    expect(mocks.updateAccount).toHaveBeenCalledTimes(1);
  });

  it("K5 返すとき、もう別の処理の印になっていたら、そのロックは消さない", async () => {
    const owner = await acquireSyncLock(20_000, fakeClock());
    row = { syncLockOwner: OTHER, syncLockUntil: after(9 * MINUTE) };

    await releaseSyncLock(owner!);

    expect(row).toEqual({
      syncLockOwner: OTHER,
      syncLockUntil: after(9 * MINUTE),
    });
  });

  it("K6 中の処理が例外なら、ロックを返してから、例外がそのまま出る", async () => {
    const error = new Error("サンプルの例外");

    await expect(
      withSyncLock(
        20_000,
        async () => {
          expect(row.syncLockOwner).not.toBeNull();
          throw error;
        },
        fakeClock(),
      ),
    ).rejects.toBe(error);

    expect(row).toEqual({ syncLockOwner: null, syncLockUntil: null });
  });
});
