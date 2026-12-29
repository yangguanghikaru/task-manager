import { connection, NextResponse } from "next/server";
import { withAuth } from "@/lib/api-auth";
import { readOrigin } from "@/lib/auth-config";
import { buildAuthUrl } from "@/lib/google-oauth";
import { GOOGLE_CONFIG_MISSING, readGoogleConfig } from "@/lib/google-account";
import {
  STATE_COOKIE,
  STATE_MAX_AGE,
  stateCookieOptions,
} from "../state-cookie";

// Google の同意画面へ移る（ADR-028）。state を作って httpOnly の cookie に入れ、callback で照合する
export const GET = withAuth(async function GET() {
  // リクエストのたびに実行する（ADR-017）
  await connection();

  const config = readGoogleConfig();
  if (config === null) {
    return Response.json({ error: GOOGLE_CONFIG_MISSING }, { status: 500 });
  }

  const state = crypto.randomUUID();
  const response = NextResponse.redirect(
    buildAuthUrl({
      clientId: config.clientId,
      redirectUri: config.redirectUri,
      state,
    }),
  );
  response.cookies.set(
    STATE_COOKIE,
    state,
    stateCookieOptions(readOrigin(config.redirectUri), STATE_MAX_AGE),
  );
  return response;
});
