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
        <label className="flex flex-col gap-1">
          名前
          <input
            className="rounded border bg-white px-2 py-1 text-black"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>

        <button
          type="submit"
          disabled={submitting}
          className="rounded bg-blue-600 px-4 py-1 text-white disabled:opacity-50"
        >
          {submitting ? "追加中…" : "追加"}
        </button>
      </form>

      {error && <p className="mt-2 text-red-500">{error}</p>}
    </div>
  );
}
