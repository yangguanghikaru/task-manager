"use client";

import { useState, type FormEvent } from "react";
import { useSaveRequest } from "./useSaveRequest";

// テキストエリアの1行を1つのキーワードにする。前後の空白・空の行・重複は API が整える
export function linesToKeywords(text: string): string[] {
  return text.split(/\r?\n/);
}

// 技術タグの追加フォーム（PersonForm と同じ形）。キーワードは1行に1つ
export default function TagForm({ onAdded }: { onAdded: () => void }) {
  const { save, error, submitting } = useSaveRequest(
    "POST",
    "/api/tags",
    "追加に失敗しました",
  );
  const [name, setName] = useState("");
  const [keywords, setKeywords] = useState("");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!(await save({ name, keywords: linesToKeywords(keywords) }))) return;

    setName("");
    setKeywords("");
    onAdded();
  }

  return (
    <div className="mt-6">
      <form onSubmit={handleSubmit} className="flex items-end gap-3">
        <label className="flex flex-col gap-1 text-muted">
          名前
          <input
            className="border bg-field px-2 py-1 text-foreground"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>

        <label className="flex flex-col gap-1 text-muted">
          キーワード（1行に1つ）
          <textarea
            className="border bg-field px-2 py-1 text-foreground"
            rows={3}
            value={keywords}
            onChange={(e) => setKeywords(e.target.value)}
          />
        </label>

        <button
          type="submit"
          disabled={submitting}
          className="bg-foreground px-4 py-1 text-background disabled:opacity-50"
        >
          {submitting ? "追加中…" : "追加"}
        </button>
      </form>

      {error && <p className="mt-2 text-danger">{error}</p>}
    </div>
  );
}
