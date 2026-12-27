import { connection } from "next/server";
import { withAuth } from "@/lib/api-auth";
import {
  getGoogleStatus,
  GOOGLE_CONFIG_MISSING,
  readGoogleConfig,
} from "@/lib/google-account";

// 連携の状態を返す（ADR-028）。S6 で使う。トークン・スコープ・カレンダーの ID の値は返さない
export const GET = withAuth(async function GET() {
  // リクエストのたびに実行する（ADR-017）
  await connection();

  if (readGoogleConfig() === null) {
    return Response.json({ error: GOOGLE_CONFIG_MISSING }, { status: 500 });
  }

  // Date は Response.json で ISO 形式の文字列になる
  return Response.json(await getGoogleStatus());
});
