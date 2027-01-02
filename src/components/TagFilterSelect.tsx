import type { TagFilter } from "@/lib/task-list";

// GET /api/tags の1件のうち、選択肢に使う項目
export type TagOption = { id: number; name: string };

/**
 * 技術タグの絞り込みの選択欄（S2 と S4 で共通）。
 * 選択肢の value は URL の ?tag= の値（タグの id か none）で、「すべて」だけ "" にする。
 * 見た目は S2 の絞り込みの欄（TaskFilterBar の FilterSelect）に合わせる
 */
export default function TagFilterSelect({
  value,
  tags,
  onChange,
}: {
  value: TagFilter; // resolveTagFilter の結果
  tags: TagOption[]; // GET /api/tags（登録順）
  onChange: (value: string | null) => void; // null は「すべて」（URL から外す）
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-sm text-muted">
      技術タグ
      <select
        className="border bg-field px-2 py-1 text-base text-foreground md:text-sm"
        value={value === "NONE" ? "none" : String(value ?? "")}
        onChange={(e) => onChange(e.target.value || null)}
      >
        <option value="">すべて</option>
        {tags.map((tag) => (
          <option key={tag.id} value={tag.id}>
            {tag.name}
          </option>
        ))}
        <option value="none">タグなし</option>
      </select>
    </label>
  );
}
