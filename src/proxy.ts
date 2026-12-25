import type { NextRequest } from "next/server";
import { isAllowedRequestOrigin } from "@/lib/request-origin";

// API の Route Handler の前に動く。ほかのサイトからの書き込みを断る（判定は request-origin.ts）
export function proxy(request: NextRequest) {
  const allowed = isAllowedRequestOrigin(
    request.method,
    request.headers.get("origin"),
    request.headers.get("host"),
  );
  if (!allowed) {
    return Response.json(
      { error: "ほかのサイトからの操作は受け付けません" },
      { status: 403 },
    );
  }
  // 何も返さなければ、そのまま Route Handler へ進む
}

export const config = {
  matcher: "/api/:path*",
};
