// S6 の「Google カレンダー」タブで使う、表示のための関数（ADR-028）。Prisma も fetch も使わない

// GET /api/google/status が返す値（日時は ISO 形式の文字列）
export type GoogleStatusData = {
  connected: boolean;
  connectedAt: string | null;
  invalidAt: string | null;
  hasCalendar: boolean;
  lastSyncAt: string | null;
  lastSyncError: string | null;
};

export type GoogleStatusKind = "connected" | "expired" | "not_connected";

/**
 * 連携の状態を3つに分ける。
 * connected が true なら連携中、false で切れた日時があれば「切れた」、それ以外は「連携していない」
 */
export function googleStatusKind(
  status: Pick<GoogleStatusData, "connected" | "invalidAt">,
): GoogleStatusKind {
  if (status.connected) return "connected";
  if (status.invalidAt !== null) return "expired";
  return "not_connected";
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * 連携した日時（ISO 形式）に7日を足した日時を、ISO 形式で返す。
 * Google の公開状態が「テスト」のあいだは、同意から7日でリフレッシュトークンが切れるので、その目安として出す
 */
export function estimateGoogleExpiry(connectedAt: string): string {
  return new Date(Date.parse(connectedAt) + SEVEN_DAYS_MS).toISOString();
}

export type GoogleCallbackMessage = {
  tone: "success" | "info" | "error";
  text: string;
};

/**
 * 連携から戻ってきたときの URL の google の値から、出す文を決める。知らない値と null は null
 */
export function googleCallbackMessage(
  param: string | null,
): GoogleCallbackMessage | null {
  switch (param) {
    case "connected":
      return { tone: "success", text: "Google カレンダーと連携しました" };
    case "denied":
      return { tone: "info", text: "連携をキャンセルしました" };
    case "error":
      return {
        tone: "error",
        text: "連携に失敗しました。もう一度お試しください",
      };
    default:
      return null;
  }
}
