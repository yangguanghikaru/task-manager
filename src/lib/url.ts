// URL が http か https で始まるか（大文字・小文字は区別しない）。
// 依頼元URLをリンクにしてよいかの判定に使う（javascript: などをリンクにしないため）
export function isHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}
