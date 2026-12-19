// Google と通信する関数（ADR-028）。ライブラリを使わず fetch だけで書く。
// 失敗は例外にせず、HTTP の status と応答の JSON（読めなければ null）を返す。
// 通信そのものができなかったとき（ネットワークの誤りなど）は status 0 にする。
// トークン・シークレット・認可コードは、例外の文・console・返す値に入れない

const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const REVOKE_ENDPOINT = "https://oauth2.googleapis.com/revoke";
const CALENDARS_ENDPOINT = "https://www.googleapis.com/calendar/v3/calendars";

// 専用カレンダーの名前とタイムゾーン
export const APP_CALENDAR_SUMMARY = "task-manager";
const APP_CALENDAR_TIME_ZONE = "Asia/Tokyo";

export type GoogleResponse = {
  status: number; // 通信できなかったときは 0
  json: unknown; // 応答の JSON。読めなければ null
};

export type GoogleClientConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
};

// fetch して、status と JSON を返す。例外は外へ出さない（中身にトークンなどが入るおそれがあるので、文も返さない）
async function request(
  url: string,
  init: RequestInit,
): Promise<GoogleResponse> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, cache: "no-store" });
  } catch {
    return { status: 0, json: null };
  }
  let json: unknown = null;
  try {
    json = await response.json();
  } catch {
    json = null;
  }
  return { status: response.status, json };
}

// application/x-www-form-urlencoded で POST する
function postForm(url: string, form: Record<string, string>) {
  return request(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(form).toString(),
  });
}

/** 認可コードを、トークン（アクセストークンとリフレッシュトークン）に交換する */
export function exchangeCode(
  config: GoogleClientConfig,
  code: string,
): Promise<GoogleResponse> {
  return postForm(TOKEN_ENDPOINT, {
    grant_type: "authorization_code",
    code,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: config.redirectUri,
  });
}

/** リフレッシュトークンで、アクセストークンを取り直す */
export function refreshAccessToken(
  config: GoogleClientConfig,
  refreshToken: string,
): Promise<GoogleResponse> {
  return postForm(TOKEN_ENDPOINT, {
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    client_id: config.clientId,
    client_secret: config.clientSecret,
  });
}

/** 専用カレンダー「task-manager」を作る。成功すれば json.id がカレンダーの ID */
export function createAppCalendar(
  accessToken: string,
): Promise<GoogleResponse> {
  return request(CALENDARS_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      summary: APP_CALENDAR_SUMMARY,
      timeZone: APP_CALENDAR_TIME_ZONE,
    }),
  });
}

/** カレンダーを1件読む。status 404 なら「ない」 */
export function getCalendar(
  accessToken: string,
  calendarId: string,
): Promise<GoogleResponse> {
  return request(`${CALENDARS_ENDPOINT}/${encodeURIComponent(calendarId)}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
}

/** トークンを取り消す（リフレッシュトークンを渡すと、連携そのものが取り消される） */
export function revokeToken(token: string): Promise<GoogleResponse> {
  return postForm(REVOKE_ENDPOINT, { token });
}

// 予定の一覧の1回で読む最大の件数（Google の上限）
const EVENTS_PAGE_SIZE = "2500";

function eventsUrl(calendarId: string, eventId?: string): string {
  const base = `${CALENDARS_ENDPOINT}/${encodeURIComponent(calendarId)}/events`;
  return eventId === undefined
    ? base
    : `${base}/${encodeURIComponent(eventId)}`;
}

export type ListEventsResult =
  { ok: true; items: unknown[] } | { ok: false; status: number };

// 予定の一覧を、nextPageToken がなくなるまで読む（listEvents と listPrimaryEvents で共通）
async function listAllPages(
  accessToken: string,
  calendarId: string,
  params: Record<string, string>,
): Promise<ListEventsResult> {
  const items: unknown[] = [];
  let pageToken: string | null = null;
  do {
    const query = new URLSearchParams(params);
    if (pageToken !== null) query.set("pageToken", pageToken);

    const response = await request(`${eventsUrl(calendarId)}?${query}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (response.status !== 200) return { ok: false, status: response.status };

    const json = response.json as { items?: unknown; nextPageToken?: unknown };
    if (Array.isArray(json?.items)) items.push(...json.items);
    pageToken =
      typeof json?.nextPageToken === "string" ? json.nextPageToken : null;
  } while (pageToken !== null);
  return { ok: true, items };
}

/**
 * カレンダーの予定を一覧する（消した予定は含めない）。nextPageToken があれば続きも読む。
 * taskId を渡すと、extendedProperties.private.taskId がその値の予定だけに絞る
 */
export function listEvents(
  accessToken: string,
  calendarId: string,
  taskId?: string,
): Promise<ListEventsResult> {
  const params: Record<string, string> = {
    maxResults: EVENTS_PAGE_SIZE,
    showDeleted: "false",
  };
  if (taskId !== undefined) {
    params.privateExtendedProperty = `taskId=${taskId}`;
  }
  return listAllPages(accessToken, calendarId, params);
}

/**
 * メインのカレンダー（primary）の、timeMin〜timeMax の予定を一覧する（S1 で出す。ADR-028）。
 * 繰り返しの予定は1回ずつに展開し（singleEvents）、開始の順に並べる。時刻は日本時間で返させる
 */
export function listPrimaryEvents(
  accessToken: string,
  range: { timeMin: string; timeMax: string },
): Promise<ListEventsResult> {
  return listAllPages(accessToken, "primary", {
    timeMin: range.timeMin,
    timeMax: range.timeMax,
    singleEvents: "true",
    orderBy: "startTime",
    timeZone: "Asia/Tokyo",
    maxResults: EVENTS_PAGE_SIZE,
    // 必要な項目だけを受け取る（説明や参加者などは受け取らない）
    fields:
      "items(id,status,eventType,summary,start,end,htmlLink),nextPageToken",
  });
}

/** 予定を作る */
export function insertEvent(
  accessToken: string,
  calendarId: string,
  body: unknown,
): Promise<GoogleResponse> {
  return request(eventsUrl(calendarId), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

/** 予定を直す（PUT で全体を置き換える。patch は quota を3回分使うため使わない） */
export function updateEvent(
  accessToken: string,
  calendarId: string,
  eventId: string,
  body: unknown,
): Promise<GoogleResponse> {
  return request(eventsUrl(calendarId, eventId), {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

/**
 * 予定を消す。404・410 は「もう消えている」ので、成功（status 204）として返す
 */
export async function deleteEvent(
  accessToken: string,
  calendarId: string,
  eventId: string,
): Promise<GoogleResponse> {
  const response = await request(eventsUrl(calendarId, eventId), {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (response.status === 404 || response.status === 410) {
    return { status: 204, json: null };
  }
  return response;
}
