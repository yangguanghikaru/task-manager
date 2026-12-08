// ファイルの大きさ（バイト数）を画面に出す形にする。
// 1024 未満は B、1024×1024 未満は KB、それ以上は MB（KB と MB は小数1桁）。
// ただし KB で丸めて "1024.0" になるとき（1MB の少し手前）は、MB で出す（"1.0 MB"）
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = (bytes / 1024).toFixed(1);
  if (kb !== "1024.0" && bytes < 1024 * 1024) return `${kb} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
