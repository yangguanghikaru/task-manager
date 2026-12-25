// 書き込みの API を、ほかのサイトから呼ばせないための判定（src/proxy.ts で使う）。
// ログインがないので、ほかのサイトのページが localhost の API へ送った要求も、断らなければそのまま通ってしまう

// 読み取りだけの method。ここでは断らない
const READ_METHODS = ["GET", "HEAD", "OPTIONS"];

/**
 * 受け付けてよい要求か。
 * - origin は Origin ヘッダー（要求を出したページのサイト）。ブラウザは、ほかのサイトへの書き込みに必ず付ける。
 *   ないとき（null。curl など）は受け付ける
 * - host は Host ヘッダー（要求の宛先）。ポートまで同じなら、同じサイトとみなす
 */
export function isAllowedRequestOrigin(
  method: string,
  origin: string | null,
  host: string | null,
): boolean {
  if (READ_METHODS.includes(method)) return true;
  if (origin === null) return true;
  // "null"（ファイルを直接開いたページなど）は URL として読めないので、ここで断る
  if (!URL.canParse(origin)) return false;
  return new URL(origin).host === host;
}
