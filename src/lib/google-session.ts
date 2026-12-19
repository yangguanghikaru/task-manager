// Google の API を呼ぶ前の準備（ADR-028）。書き込み（同期）と読み取り（S1 の予定）の両方で使う。
// 連携していればアクセストークンを取り直す。リフレッシュトークンが切れていたら（invalid_grant）、切れた日時を記録する。
// それ以外の失敗は記録しない（書き込みの同期の失敗だけを lastSyncError に書くのは、呼ぶ側で行う）
import { prisma } from "@/lib/prisma";
import { refreshAccessToken } from "@/lib/google-client";
import { readGoogleConfig } from "@/lib/google-account";
import { isInvalidGrant, parseTokenResponse } from "@/lib/google-oauth";

// GoogleAccount は1行だけ持つ（id は常に 1）
const ACCOUNT_ID = 1;

export const GOOGLE_INVALID_GRANT_MESSAGE =
  "Google との連携が切れました。設定から再連携してください";

export type GoogleSession =
  | { kind: "not_connected" }
  | { kind: "invalid"; error: string } // リフレッシュトークンが切れた（記録済み）
  | { kind: "token_failed"; status: number } // そのほかの理由で、アクセストークンを取れなかった
  | { kind: "ready"; accessToken: string; calendarId: string };

/**
 * 連携していて（refreshToken と calendarId があり、切れていない）、アクセストークンを取り直せたら ready。
 * invalid_grant なら、invalidAt を今にし、lastSyncError に連携切れの文を書いて invalid
 */
export async function openGoogleSession(): Promise<GoogleSession> {
  const config = readGoogleConfig();
  const account = await prisma.googleAccount.findUnique({
    where: { id: ACCOUNT_ID },
    select: { refreshToken: true, calendarId: true, invalidAt: true },
  });
  if (
    config === null ||
    account === null ||
    account.refreshToken === null ||
    account.calendarId === null ||
    account.invalidAt !== null
  ) {
    return { kind: "not_connected" };
  }

  const response = await refreshAccessToken(config, account.refreshToken);
  if (isInvalidGrant(response.json)) {
    await prisma.googleAccount.update({
      where: { id: ACCOUNT_ID },
      data: {
        invalidAt: new Date(),
        lastSyncError: GOOGLE_INVALID_GRANT_MESSAGE,
      },
    });
    return { kind: "invalid", error: GOOGLE_INVALID_GRANT_MESSAGE };
  }
  const token = parseTokenResponse(response.json);
  if (response.status !== 200 || !token.ok) {
    return { kind: "token_failed", status: response.status };
  }
  return {
    kind: "ready",
    accessToken: token.accessToken,
    calendarId: account.calendarId,
  };
}
