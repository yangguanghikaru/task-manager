import { describe, expect, it } from "vitest";
import {
  buildAuthUrl,
  GOOGLE_CALENDAR_SCOPES,
  isInvalidGrant,
  isValidState,
  missingScopes,
  parseTokenResponse,
} from "@/lib/google-oauth";

const WRITE_SCOPE = "https://www.googleapis.com/auth/calendar.app.created";
const READ_SCOPE =
  "https://www.googleapis.com/auth/calendar.events.owned.readonly";

describe("buildAuthUrl", () => {
  it("O1: 認可 URL の形", () => {
    const redirectUri = "http://localhost:3000/api/google/callback";
    const url = new URL(
      buildAuthUrl({ clientId: "cid", redirectUri, state: "st1" }),
    );
    expect(url.origin + url.pathname).toBe(
      "https://accounts.google.com/o/oauth2/v2/auth",
    );
    const params = url.searchParams;
    expect(params.get("client_id")).toBe("cid");
    expect(params.get("redirect_uri")).toBe(redirectUri);
    expect(params.get("response_type")).toBe("code");
    expect(params.get("access_type")).toBe("offline");
    expect(params.get("prompt")).toBe("consent");
    expect(params.get("state")).toBe("st1");
    expect(params.get("scope")).toBe(`${WRITE_SCOPE} ${READ_SCOPE}`);
  });
});

describe("isValidState", () => {
  it.each([
    {
      no: "V1",
      note: "state が同じ",
      cookie: "abc",
      query: "abc",
      expected: true,
    },
    {
      no: "V2",
      note: "state が違う",
      cookie: "abc",
      query: "abd",
      expected: false,
    },
    {
      no: "V3",
      note: "cookie がない",
      cookie: undefined,
      query: "abc",
      expected: false,
    },
    { no: "V4", note: "両方空", cookie: "", query: "", expected: false },
  ])("$no: $note", ({ cookie, query, expected }) => {
    expect(isValidState(cookie, query)).toBe(expected);
  });
});

describe("parseTokenResponse", () => {
  it("T1: 全部ある応答", () => {
    expect(
      parseTokenResponse({
        access_token: "at",
        refresh_token: "rt",
        scope: "s1 s2",
        expires_in: 3599,
      }),
    ).toEqual({
      ok: true,
      accessToken: "at",
      refreshToken: "rt",
      scope: "s1 s2",
    });
  });

  it("T2: リフレッシュトークンがない", () => {
    expect(parseTokenResponse({ access_token: "at" })).toEqual({
      ok: true,
      accessToken: "at",
      refreshToken: null,
      scope: null,
    });
  });

  it("T3: エラーの応答", () => {
    expect(parseTokenResponse({ error: "invalid_grant" })).toEqual({
      ok: false,
      error: "invalid_grant",
    });
  });

  it("T4: 形が違う", () => {
    expect(parseTokenResponse(null).ok).toBe(false);
  });
});

describe("isInvalidGrant", () => {
  it("G1: 失効の判定", () => {
    expect(isInvalidGrant({ error: "invalid_grant" })).toBe(true);
  });

  it("G2: ほかのエラー", () => {
    expect(isInvalidGrant({ error: "invalid_client" })).toBe(false);
  });
});

describe("missingScopes", () => {
  it("M1: 2つとも許可", () => {
    expect(missingScopes(`${READ_SCOPE} ${WRITE_SCOPE}`)).toEqual([]);
  });

  it("M2: 1つだけ許可", () => {
    expect(missingScopes(READ_SCOPE)).toEqual([WRITE_SCOPE]);
  });

  it("M3: null", () => {
    expect(missingScopes(null)).toEqual([...GOOGLE_CALENDAR_SCOPES]);
    expect(missingScopes(null)).toEqual([WRITE_SCOPE, READ_SCOPE]);
  });
});
