import { withAuth } from "@/lib/api-auth";
import { GOOGLE_CONFIG_MISSING, readGoogleConfig } from "@/lib/google-account";
import { syncAll } from "@/lib/google-calendar-writer";

// 全件を合わせ直す（ADR-028。S6 の「今すぐ同期」）。
// 連携していなければ 409、Google との同期に失敗したら 502（error は lastSyncError と同じ文）
export const POST = withAuth(async function POST() {
  if (readGoogleConfig() === null) {
    return Response.json({ error: GOOGLE_CONFIG_MISSING }, { status: 500 });
  }

  const result = await syncAll();
  if (!result.ok) {
    return Response.json(
      { error: result.error },
      { status: result.reason === "not_connected" ? 409 : 502 },
    );
  }
  return Response.json({
    created: result.created,
    updated: result.updated,
    deleted: result.deleted,
  });
});
