import type { ReactNode } from "react";
import { TASK_STATUS_LABELS } from "@/lib/labels";
import TagFilterSelect, { type TagOption } from "@/components/TagFilterSelect";
import type { TaskFilters } from "@/lib/task-list";

export type PersonRow = { id: number; name: string; isMe: boolean };

// 絞り込みに使う URL のパラメーター
export const FILTER_KEYS = [
  "status",
  "assignee",
  "requester",
  "due",
  "tag",
] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];

type Props = {
  filters: TaskFilters; // resolveTaskFilters の結果
  people: PersonRow[];
  tags: TagOption[]; // GET /api/tags（登録順）
  onChange: (key: FilterKey, value: string | null) => void; // null は初期値（URL から外す）
};

// 一覧の上の絞り込みの欄。選択肢の value は URL の値と同じで、初期値だけ "" にする。
// 選択欄をスマホで text-base（16px）にするのは、iPhone の Safari が、16px より小さい欄を押すと画面を拡大するため
export default function TaskFilterBar({
  filters,
  people,
  tags,
  onChange,
}: Props) {
  const me = people.filter((p) => p.isMe);
  const others = people.filter((p) => !p.isMe);

  return (
    <div className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-5">
      <FilterSelect
        label="ステータス"
        value={filters.status === "UNFINISHED" ? "" : filters.status}
        onChange={(value) => onChange("status", value)}
      >
        <option value="">未完了</option>
        {Object.entries(TASK_STATUS_LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
        <option value="ALL">すべて</option>
      </FilterSelect>

      <FilterSelect
        label="担当者"
        value={String(filters.assigneeId ?? "")}
        onChange={(value) => onChange("assignee", value)}
      >
        <option value="">すべて</option>
        {[...me, ...others].map((p) => (
          <option key={p.id} value={p.id}>
            {p.isMe ? `${p.name}（自分）` : p.name}
          </option>
        ))}
      </FilterSelect>

      <FilterSelect
        label="依頼者"
        value={
          filters.requesterId === "NONE"
            ? "none"
            : String(filters.requesterId ?? "")
        }
        onChange={(value) => onChange("requester", value)}
      >
        <option value="">すべて</option>
        {others.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
        <option value="none">依頼者なし</option>
      </FilterSelect>

      <FilterSelect
        label="期日"
        value={filters.due ?? ""}
        onChange={(value) => onChange("due", value)}
      >
        <option value="">すべて</option>
        <option value="overdue">期限切れ</option>
        <option value="today">今日</option>
        <option value="week">今週</option>
        <option value="none">期日なし</option>
      </FilterSelect>

      <TagFilterSelect
        value={filters.tag}
        tags={tags}
        onChange={(value) => onChange("tag", value)}
      />
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string | null) => void;
  children: ReactNode;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-sm text-muted">
      {label}
      <select
        className="border bg-field px-2 py-1 text-base text-foreground md:text-sm"
        value={value}
        onChange={(e) => onChange(e.target.value || null)}
      >
        {children}
      </select>
    </label>
  );
}
