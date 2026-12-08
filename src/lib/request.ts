// sendRequest の結果。
// - 成功：status は res.status。204 なら data は null（返事を読まない）
// - 失敗：status は res.status。サーバーにつながらないときは null。error は API のエラー文か、決まった文
export type RequestResult<T> =
  | { ok: true; status: number; data: T | null }
  | { ok: false; status: number | null; error: string };

/**
 * 画面から API へ送る処理（POST・PATCH・DELETE）。例外は外に投げず、結果を返す。
 * - body があるときだけ、JSON にして送り、Content-Type をつける（DELETE はどちらもつけない）
 * - body が FormData のときは、JSON にせずそのまま送り、Content-Type はつけない（添付ファイルを送るとき）
 * - 失敗したら、API のエラー文（なければ defaultError）を error に入れる。
 *   返事が JSON でないときと、サーバーにつながらないときも defaultError
 * - 「送っている間の2回目を無視する」「404 を特別に扱う」は、ここでは行わない（呼ぶ側で行う）
 * 注意：res.json() の結果に型をつけるのは、この関数の中（T）だけにする。
 * ここは型のチェックが効かない境目なので、API の返す項目を変えたら、呼ぶ側が渡す T も合わせて直す
 */
export async function sendRequest<T>(
  url: string,
  options: {
    method: "POST" | "PATCH" | "DELETE";
    body?: unknown;
    defaultError: string;
  },
): Promise<RequestResult<T>> {
  const { method, body, defaultError } = options;
  let init: RequestInit;
  if (body === undefined) {
    init = { method };
  } else if (body instanceof FormData) {
    // ファイルを送るとき。Content-Type は、ブラウザが boundary（区切りの文字列）つきでつけるので、ここではつけない
    init = { method, body };
  } else {
    init = {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    };
  }

  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    // サーバーにつながらないときなど（fetch が例外を投げる）
    return { ok: false, status: null, error: defaultError };
  }

  try {
    if (res.ok) {
      if (res.status === 204)
        return { ok: true, status: res.status, data: null };
      const data: T = await res.json();
      return { ok: true, status: res.status, data };
    }
    const result: { error?: string } = await res.json();
    return {
      ok: false,
      status: res.status,
      error: result.error ?? defaultError,
    };
  } catch {
    // 返事が JSON として読めないとき
    return { ok: false, status: res.status, error: defaultError };
  }
}
