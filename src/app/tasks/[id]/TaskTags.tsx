"use client";

import { useRef, useState } from "react";
import { sendRequest } from "@/lib/request";
import { suggestTags } from "@/lib/task-tags";
import type { TagMasterRow, TaskTagRow } from "./task-detail-types";

const DEFAULT_ERROR = "タグの保存に失敗しました";

// S3 の「技術タグ」の欄（ADR-024）。付いているタグ、キーワードの一致による候補、手で足す選択欄。
// 押したらすぐ保存し、API が返したタグの一覧を onChanged で渡す（取り直さない）
export default function TaskTags({
  taskId,
  title,
  recordBodies,
  tags,
  allTags,
  onChanged,
}: {
  taskId: number;
  title: string;
  recordBodies: string[]; // 画面にある対応記録の本文（記録を変えたら、候補も変わる）
  tags: TaskTagRow[]; // 付いているタグ
  allTags: TagMasterRow[]; // GET /api/tags（登録順）
  onChanged: (tags: TaskTagRow[]) => void;
}) {
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false); // 送っている間だけ true（表示に使う）
  const submittingRef = useRef(false); // 同じく送っている間だけ true（2回目を止める判定に使う。ProjectReportCard と同じ）
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const attachedIds = tags.map((t) => t.id);
  const suggestions = suggestTags({
    title,
    recordBodies,
    tags: allTags,
    attachedTagIds: attachedIds,
  });
  const unattached = allTags.filter((t) => !attachedIds.includes(t.id));
  // 選んだタグが付いてしまったとき（候補から足したなど）は、付いていない最初のタグにする
  const selected =
    unattached.find((t) => t.id === selectedId) ?? unattached[0] ?? null;

  async function send(method: "POST" | "DELETE", tagId: number) {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setError("");
    // 注意：返事の型は、sendRequest に渡すところだけでつける（API の返す項目を変えたら、ここも合わせて直す）
    const result = await sendRequest<TaskTagRow[]>(
      method === "POST"
        ? `/api/tasks/${taskId}/tags`
        : `/api/tasks/${taskId}/tags/${tagId}`,
      {
        method,
        body: method === "POST" ? { tagId } : undefined,
        defaultError: DEFAULT_ERROR,
      },
    );
    submittingRef.current = false;
    setSubmitting(false);
    if (!result.ok || result.data === null) {
      setError(result.ok ? DEFAULT_ERROR : result.error);
      return;
    }
    onChanged(result.data);
  }

  return (
    <section className="mb-8 max-w-2xl">
      <h2 className="mb-3 text-lg font-bold">技術タグ</h2>

      {/* 付いているタグ */}
      {tags.length === 0 ? (
        <p className="mb-2 text-gray-500">なし</p>
      ) : (
        <ul className="mb-2 flex flex-wrap gap-2">
          {tags.map((tag) => (
            <li
              key={tag.id}
              className="flex items-center gap-1 rounded border px-2 py-0.5"
            >
              {tag.name}
              <button
                type="button"
                aria-label={`${tag.name}を外す`}
                onClick={() => send("DELETE", tag.id)}
                disabled={submitting}
                className="text-gray-500 hover:text-black disabled:opacity-50"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* 候補（なければこの行を出さない） */}
      {suggestions.length > 0 && (
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <span className="text-gray-500">候補：</span>
          {suggestions.map(({ tag, matched }) => (
            <button
              key={tag.id}
              type="button"
              onClick={() => send("POST", tag.id)}
              disabled={submitting}
              className="rounded border border-dashed px-2 py-0.5 text-blue-600 hover:bg-gray-50 disabled:opacity-50"
            >
              ＋ {tag.name}
              {matched !== tag.name && `（${matched}）`}
            </button>
          ))}
        </div>
      )}

      {/* 手で足す（付いていないタグがなければ出さない） */}
      {selected !== null && (
        <div className="flex items-center gap-2">
          <select
            aria-label="追加するタグ"
            className="min-w-0 rounded border bg-white px-2 py-1 text-black"
            value={selected.id}
            onChange={(e) => setSelectedId(Number(e.target.value))}
            disabled={submitting}
          >
            {unattached.map((tag) => (
              <option key={tag.id} value={tag.id}>
                {tag.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => send("POST", selected.id)}
            disabled={submitting}
            className="shrink-0 rounded border px-4 py-1 disabled:opacity-50"
          >
            追加
          </button>
        </div>
      )}

      {error && <p className="mt-2 text-red-500">{error}</p>}
    </section>
  );
}
