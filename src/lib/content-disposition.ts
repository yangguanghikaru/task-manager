// 添付ファイルを返すときの Content-Disposition ヘッダーを作る

/**
 * ブラウザで開く（inline）ときの Content-Disposition を返す。
 * - fallbackName：ASCII だけの名前（呼ぶ側が渡す。ここでは確かめない）。filename* に対応しないブラウザが使う
 * - fileName：元の名前（日本語のこともある）。filename* に UTF-8 で書く（RFC 5987）
 *
 * RFC 5987 では ' ( ) * をそのまま書けないが、encodeURIComponent はこの4文字を変えないので、あとから変える
 */
export function inlineContentDisposition(
  fallbackName: string,
  fileName: string,
): string {
  const encoded = encodeURIComponent(fileName).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `inline; filename="${fallbackName}"; filename*=UTF-8''${encoded}`;
}
