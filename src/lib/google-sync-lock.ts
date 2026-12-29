// Google への同期が、同時に2つ動かないようにするロック（ADR-029）。
// 公開版では同じアプリが同時にいくつも動くので、どれからも見える DB（GoogleAccount の行）に、処理の印と期限を置く
import { prisma } from "@/lib/prisma";

// GoogleAccount は1行だけ持つ（id は常に 1）
const ACCOUNT_ID = 1;

// Vercel の無料プランの関数は、長くても5分で止められる。止められた処理はロックを返せないが、必ず期限が切れる
const LOCK_MS = 5 * 60_000;
const RETRY_MS = 1_000;

// 今の時刻と待ち方。テストでは、本当に待たないものに差し替える
export type SyncClock = {
  now: () => Date;
  sleep: (ms: number) => Promise<void>;
};

const realClock: SyncClock = {
  now: () => new Date(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

/**
 * ロックを取り、自分の印を返す。取れなければ1秒おきに試し、waitMs を過ぎたら null を返す
 */
export async function acquireSyncLock(
  waitMs: number,
  clock: SyncClock = realClock,
): Promise<string | null> {
  const owner = crypto.randomUUID();
  const giveUpAt = clock.now().getTime() + waitMs;
  for (;;) {
    const now = clock.now();
    // 空いているかの確認と書き換えを、1つの UPDATE で行う。
    // 先に読んでから書くと、その間にほかの処理が取ることがある
    const { count } = await prisma.googleAccount.updateMany({
      where: {
        id: ACCOUNT_ID,
        OR: [{ syncLockUntil: null }, { syncLockUntil: { lt: now } }],
      },
      data: {
        syncLockOwner: owner,
        syncLockUntil: new Date(now.getTime() + LOCK_MS),
      },
    });
    if (count === 1) return owner;
    if (clock.now().getTime() >= giveUpAt) return null;
    await clock.sleep(RETRY_MS);
  }
}

/**
 * ロックを返す。期限が切れて、もうほかの処理が取っていたら、何もしない。
 * 失敗しても例外にしない（期限で切れるため）
 */
export async function releaseSyncLock(owner: string): Promise<void> {
  try {
    await prisma.googleAccount.updateMany({
      where: { id: ACCOUNT_ID, syncLockOwner: owner },
      data: { syncLockOwner: null, syncLockUntil: null },
    });
  } catch (e) {
    // 例外の文に何が入るか分からないので、種類の名前だけを出す
    console.error(
      `[google/sync] ロックを返せなかった（${e instanceof Error ? e.name : "unknown"}）。期限が切れるのを待つ`,
    );
  }
}

/**
 * ロックを取ってから fn を動かし、終わったら（失敗でも例外でも）ロックを返す。
 * 取れなければ fn を動かさず、{ locked: false } を返す
 */
export async function withSyncLock<T>(
  waitMs: number,
  fn: () => Promise<T>,
  clock?: SyncClock,
): Promise<{ locked: true; value: T } | { locked: false }> {
  const owner = await acquireSyncLock(waitMs, clock);
  if (owner === null) return { locked: false };
  try {
    return { locked: true, value: await fn() };
  } finally {
    await releaseSyncLock(owner);
  }
}
