// Google との連携・解除・状態（ADR-028）。DB（GoogleAccount）と Google との通信をつなぐ手順。
// route.ts を薄くするため、ここに置く。トークン・シークレット・認可コードは、console にも返す値にも入れない
import { prisma } from "@/lib/prisma";
import {
  createAppCalendar,
  exchangeCode,
  getCalendar,
  revokeToken,
  type GoogleClientConfig,
} from "@/lib/google-client";
import { missingScopes, parseTokenResponse } from "@/lib/google-oauth";

// GoogleAccount は1行だけ持つ（id は常に 1）
const ACCOUNT_ID = 1;

export const GOOGLE_CONFIG_MISSING = "Google の設定（.env.local）がありません";

/**
 * .env.local の3つの値を読む。どれかがなければ null（値そのものは、どこにも出さない）
 */
export function readGoogleConfig(): GoogleClientConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;
  if (!clientId || !clientSecret || !redirectUri) return null;
  return { clientId, clientSecret, redirectUri };
}

// 連携に失敗した理由の種類（サーバーの console にだけ出す。URL には入れない）
export type ConnectFailure =
  | "token_exchange_failed"
  | "missing_refresh_token"
  | "missing_scope"
  | "calendar_check_failed"
  | "calendar_create_failed";

/**
 * 認可コードをトークンに交換し、専用カレンダーを確かめて（なければ作って）、GoogleAccount に保存する。
 * 成功なら null、失敗なら理由の種類を返す
 */
export async function connectGoogleAccount(
  config: GoogleClientConfig,
  code: string,
): Promise<ConnectFailure | null> {
  // 1. コードをトークンに交換する
  const tokenResponse = await exchangeCode(config, code);
  const token = parseTokenResponse(tokenResponse.json);
  if (!token.ok) return "token_exchange_failed";
  if (token.refreshToken === null) return "missing_refresh_token";
  if (missingScopes(token.scope).length > 0) return "missing_scope";

  // 2. 前に作った専用カレンダーがあれば使い、なければ（404・ID がない）作る
  const current = await prisma.googleAccount.findUnique({
    where: { id: ACCOUNT_ID },
    select: { calendarId: true },
  });
  let calendarId = current?.calendarId ?? null;
  if (calendarId !== null) {
    const found = await getCalendar(token.accessToken, calendarId);
    if (found.status === 404) {
      calendarId = null;
    } else if (found.status !== 200) {
      return "calendar_check_failed";
    }
  }
  if (calendarId === null) {
    const created = await createAppCalendar(token.accessToken);
    const id =
      created.status === 200 &&
      typeof created.json === "object" &&
      created.json !== null &&
      typeof (created.json as { id?: unknown }).id === "string"
        ? (created.json as { id: string }).id
        : null;
    if (id === null) return "calendar_create_failed";
    calendarId = id;
  }

  // 3. 保存する（アクセストークンは保存しない）
  const data = {
    refreshToken: token.refreshToken,
    scope: token.scope,
    connectedAt: new Date(),
    invalidAt: null,
    calendarId,
  };
  await prisma.googleAccount.upsert({
    where: { id: ACCOUNT_ID },
    update: data,
    create: { id: ACCOUNT_ID, ...data },
  });
  return null;
}

/**
 * 連携を解除する。リフレッシュトークンを取り消し（失敗しても続ける）、トークンの項目だけを空にする。
 * 専用カレンダーの ID と同期の記録は残す（つなぎ直したときに同じカレンダーを使うため。ADR-028）
 */
export async function disconnectGoogleAccount(): Promise<void> {
  const current = await prisma.googleAccount.findUnique({
    where: { id: ACCOUNT_ID },
    select: { refreshToken: true },
  });
  if (current === null) return;

  if (current.refreshToken !== null) {
    const revoked = await revokeToken(current.refreshToken);
    if (revoked.status !== 200) {
      // 取り消せなくても、アプリの側では解除する（Google の画面から手で取り消せる）
      console.warn(
        `[google] トークンの取り消しに失敗した（status ${revoked.status}）。DB の解除は続ける`,
      );
    }
  }

  await prisma.googleAccount.update({
    where: { id: ACCOUNT_ID },
    data: {
      refreshToken: null,
      scope: null,
      connectedAt: null,
      invalidAt: null,
    },
  });
}

export type GoogleStatus = {
  connected: boolean;
  connectedAt: Date | null;
  invalidAt: Date | null;
  hasCalendar: boolean;
  lastSyncAt: Date | null;
  lastSyncError: string | null;
};

/**
 * 連携の状態を返す。refreshToken・scope・calendarId の値そのものは返さない
 */
export async function getGoogleStatus(): Promise<GoogleStatus> {
  const row = await prisma.googleAccount.findUnique({
    where: { id: ACCOUNT_ID },
  });
  if (row === null) {
    return {
      connected: false,
      connectedAt: null,
      invalidAt: null,
      hasCalendar: false,
      lastSyncAt: null,
      lastSyncError: null,
    };
  }
  return {
    connected: row.refreshToken !== null && row.invalidAt === null,
    connectedAt: row.connectedAt,
    invalidAt: row.invalidAt,
    hasCalendar: row.calendarId !== null,
    lastSyncAt: row.lastSyncAt,
    lastSyncError: row.lastSyncError,
  };
}
