"use client";

import { useState, type FormEvent } from "react";
import { PROJECT_CATEGORY_LABELS, PROJECT_PHASE_LABELS } from "@/lib/labels";
import type {
  ProjectCategoryValue,
  ProjectPhaseValue,
} from "@/lib/master-validation";
import { buildProjectPayload } from "./project-form";
import { useSaveRequest } from "./useSaveRequest";

const INITIAL_CATEGORY: ProjectCategoryValue = "WORK";
const INITIAL_PHASE: ProjectPhaseValue = "INITIAL_BUILD";

// プロジェクトの追加フォーム。追加するプロジェクトはいつも進行中なので、ステータスの欄はない。
// 区分が個人のあいだは、フェーズと PL 名の欄を出さない（ADR-027）。入力していた値は state に残すので、業務に戻すとそのまま出る
export default function ProjectForm({ onAdded }: { onAdded: () => void }) {
  const { save, error, submitting } = useSaveRequest(
    "POST",
    "/api/projects",
    "追加に失敗しました",
  );
  const [name, setName] = useState("");
  const [category, setCategory] =
    useState<ProjectCategoryValue>(INITIAL_CATEGORY);
  const [phase, setPhase] = useState<ProjectPhaseValue>(INITIAL_PHASE);
  const [plName, setPlName] = useState("");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const payload = buildProjectPayload({ name, category, phase, plName });
    if (!(await save(payload))) return;

    setName("");
    setCategory(INITIAL_CATEGORY);
    setPhase(INITIAL_PHASE);
    setPlName("");
    onAdded();
  }

  const inputClass = "rounded border bg-white px-2 py-1 text-black";

  return (
    <div className="mt-6">
      <form onSubmit={handleSubmit} className="flex items-end gap-3">
        <label className="flex flex-col gap-1">
          名前
          <input
            className={inputClass}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>

        <label className="flex flex-col gap-1">
          区分
          <select
            className={inputClass}
            value={category}
            onChange={(e) =>
              setCategory(e.target.value as ProjectCategoryValue)
            }
          >
            {Object.entries(PROJECT_CATEGORY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>

        {category === "WORK" && (
          <>
            <label className="flex flex-col gap-1">
              フェーズ
              <select
                className={inputClass}
                value={phase}
                onChange={(e) => setPhase(e.target.value as ProjectPhaseValue)}
              >
                {Object.entries(PROJECT_PHASE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              PL 名
              <input
                className={inputClass}
                value={plName}
                onChange={(e) => setPlName(e.target.value)}
              />
            </label>
          </>
        )}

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
