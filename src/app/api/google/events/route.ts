import { connection } from "next/server";
import { withAuth } from "@/lib/api-auth";
import { getTodayInTokyo } from "@/lib/date";
import { listPrimaryEvents } from "@/lib/google-client";
import {
  calendarRange,
  toCalendarItem,
  type CalendarItem,
} from "@/lib/google-calendar-read";
import { openGoogleSession } from "@/lib/google-session";

const READ_FAILED = "Google カレンダーの予定を読み込めませんでした";

// メインのカレンダーの、今日〜7日先の予定を返す（ADR-028。S1 で使う）。予定は DB に保存しない。
// 読み取りの失敗は lastSyncError に書かない（連携切れの記録だけは openGoogleSession が行う）。
// トークンや Google の応答の本文は、返さず、console にも出さない
export const GET = withAuth(async function GET() {
  // リクエストのたびに実行する（ADR-017）
  await connection();

  const session = await openGoogleSession();
  if (session.kind === "not_connected") {
    return Response.json({ connected: false, events: [] });
  }
  if (session.kind === "invalid") {
    return Response.json({ error: session.error }, { status: 502 });
  }
  if (session.kind === "token_failed") {
    return Response.json({ error: READ_FAILED }, { status: 502 });
  }

  const listed = await listPrimaryEvents(
    session.accessToken,
    calendarRange(getTodayInTokyo(new Date())),
  );
  if (!listed.ok) {
    return Response.json({ error: READ_FAILED }, { status: 502 });
  }

  const events = listed.items
    .map(toCalendarItem)
    .filter((e): e is CalendarItem => e !== null);
  return Response.json({ connected: true, events });
});
