/**
 * URL の id の文字列（/api/tasks/[id] の [id]、?selected= や ?project= の値など）を数値にする。
 * 先頭が0でない正の整数でなければ null（"01" や "1.5" は不正）。
 *
 * 9007199254740991 を超える値も null にする。Number() で正確に表せず、別の id で検索してしまうため
 * （例："9007199254740993" は 9007199254740992 になる）。
 */
export function parseIdParam(param: string): number | null {
  if (!/^[1-9][0-9]*$/.test(param)) return null;
  const id = Number(param);
  return Number.isSafeInteger(id) ? id : null;
}
