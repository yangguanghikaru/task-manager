"use client";

import { useState, type FormEvent } from "react";
import { useSaveRequest } from "./useSaveRequest";

// 人の追加フォーム。追加する人はいつも自分以外なので、「自分」の欄はない
export default function PersonForm({ onAdded }: { onAdded: () => void }) {
  const { save, error, submitting } = useSaveRequest(
    "POST",
    "/api/people",
    "追加に失敗しました",
  );
  const [name, setName] = useState("");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!(await save({ name }))) return;

    setName("");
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
