"use client";

import Markdown from "@/components/Markdown";
import type { TaskKindValue } from "@/lib/labels";
import { hideEmptyTemplateSections } from "@/lib/record-template";

/**
 * 対応記録の本文の入力欄（S3 だけで使う。追加フォームと、記録の編集の両方で使う）。
 * 「書く／プレビュー」の切り替えと、入力欄（またはプレビュー）を出す。
 * 本文とプレビュー中かどうかは、親が持つ（保存したあと「書く」に戻すなど、親が決めるため）
 */
export default function RecordBodyEditor({
  kind,
  body,
  onBodyChange,
  preview,
  onPreviewChange,
}: {
  kind: TaskKindValue;
  body: string;
  onBodyChange: (body: string) => void;
  preview: boolean;
  onPreviewChange: (preview: boolean) => void;
}) {
  return (
    <>
      <div className="mb-2 flex gap-2" role="group" aria-label="表示の切り替え">
        <ModeButton
          label="書く"
          selected={!preview}
          onClick={() => onPreviewChange(false)}
        />
        <ModeButton
          label="プレビュー"
          selected={preview}
          onClick={() => onPreviewChange(true)}
        />
      </div>

      {preview ? (
        <div className="min-h-60 overflow-x-auto rounded border p-3 md:overflow-visible">
          {/* 一覧と同じく、書かなかった型の見出しは隠す（入力欄の中身と、送る本文は変えない） */}
          <Markdown>{hideEmptyTemplateSections(body, kind)}</Markdown>
        </div>
      ) : (
        <textarea
          aria-label="対応記録の本文"
          rows={10}
          className="w-full rounded border bg-white px-2 py-1 font-mono text-black"
          value={body}
          onChange={(e) => onBodyChange(e.target.value)}
        />
      )}
    </>
  );
}

// 「書く／プレビュー」の切り替えボタン
function ModeButton({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`rounded border px-3 py-1 text-sm ${selected ? "bg-blue-600 text-white" : ""}`}
    >
      {label}
    </button>
  );
}
