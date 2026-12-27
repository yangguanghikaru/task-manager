import { withAuth } from "@/lib/api-auth";
import {
  disconnectGoogleAccount,
  GOOGLE_CONFIG_MISSING,
  readGoogleConfig,
} from "@/lib/google-account";

// 連携を解除する（ADR-028）。トークンだけを消し、専用カレンダーの ID と同期の記録は残す
export const POST = withAuth(async function POST() {
  if (readGoogleConfig() === null) {
    return Response.json({ error: GOOGLE_CONFIG_MISSING }, { status: 500 });
  }

  await disconnectGoogleAccount();
  return Response.json({ connected: false });
});
