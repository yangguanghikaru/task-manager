// 追加や変更のあとの取り直しに失敗したときの文（S2・S5・S6 で共通）
export const RELOAD_ERROR =
  "最新の状態を読み込めませんでした。画面を読み込み直してください";

/**
 * 取り直しに失敗したことを、画面の上に赤字で出す。message が null なら何も出さない。
 * 前に読み込めた中身はそのまま残す（画面全体をエラーにしない）ので、呼ぶ側は result を変えない
 */
export default function ReloadError({ message }: { message: string | null }) {
  if (message === null) return null;
  return <p className="mb-4 text-red-500">{message}</p>;
}
