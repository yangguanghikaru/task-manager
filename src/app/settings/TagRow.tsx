"use client";

import { useState } from "react";
import { linesToKeywords } from "./TagForm";
import { useSaveRequest } from "./useSaveRequest";

export type TagRowData = { id: number; name: string; keywords: string[] };

// 技術タグの一覧の1行。「編集」で、その行を入力欄にする
export default function TagRow({
  tag,
  onUpdated,
}: {
  tag: TagRowData;
  onUpdated: () => void;
}) {
  const [editing, setEditing] = useState(false);

  if (editing) {
    // 編集中の行は別の部品にする。開くたびに作り直されるので、前の入力やエラーが残らない
    return (
      <TagEditRow
        tag={tag}
        onSaved={() => {
          setEditing(false);
          onUpdated();
        }}
        onCancel={() => setEditing(false)}
      />
    );
  }

  return (
    <tr className="border-b">
      <td className="py-2">{tag.name}</td>
      <td className="py-2">
        {tag.keywords.length > 0 ? tag.keywords.join("、") : "—"}
      </td>
      <td className="py-2">
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="text-blue-600 hover:underline"
        >
          編集
        </button>
      </td>
    </tr>
  );
}

function TagEditRow({
  tag,
  onSaved,
  onCancel,
}: {
  tag: TagRowData;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const { save, error, submitting } = useSaveRequest(
    "PATCH",
    `/api/tags/${tag.id}`,
    "保存に失敗しました",
  );
  const [name, setName] = useState(tag.name);
  const [keywords, setKeywords] = useState(tag.keywords.join("\n"));

  async function handleSave() {
    if (!(await save({ name, keywords: linesToKeywords(keywords) }))) return;
    onSaved();
  }

  return (
    <>
      <tr className={error ? "" : "border-b"}>
        <td className="py-2 align-top">
          <input
            aria-label="名前"
            className="rounded border bg-white px-2 py-1 text-black"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </td>
        <td className="py-2 align-top">
          <textarea
            aria-label="キーワード（1行に1つ）"
            className="w-full rounded border bg-white px-2 py-1 text-black"
            rows={4}
            value={keywords}
            onChange={(e) => setKeywords(e.target.value)}
          />
        </td>
        <td className="py-2 align-top">
          <div className="flex gap-3">
            <button
              type="button"
              onClick={handleSave}
              disabled={submitting}
              className="rounded bg-blue-600 px-4 py-1 text-white disabled:opacity-50"
            >
              {submitting ? "保存中…" : "保存"}
            </button>
            <button
              type="button"
              onClick={onCancel}
              disabled={submitting}
              className="hover:underline disabled:opacity-50"
            >
              キャンセル
            </button>
          </div>
        </td>
      </tr>
      {error && (
        <tr className="border-b">
          <td colSpan={3} className="pb-2 text-red-500">
            {error}
          </td>
        </tr>
      )}
    </>
  );
}
