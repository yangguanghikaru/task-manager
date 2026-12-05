"use client";

import type { ProjectStatusValue } from "@/lib/labels";
import { useSaveRequest } from "./useSaveRequest";

// プロジェクトを終了にする・進行中に戻すボタン。いつでも戻せるので、押したらすぐに保存する
export default function ProjectStatusButton({
  id,
  status,
  onUpdated,
}: {
  id: number;
  status: ProjectStatusValue;
  onUpdated: () => void;
}) {
  const { save, error, submitting } = useSaveRequest(
    "PATCH",
    `/api/projects/${id}`,
    "更新に失敗しました",
  );
  const inProgress = status === "IN_PROGRESS";

  async function handleClick() {
    const next: ProjectStatusValue = inProgress ? "FINISHED" : "IN_PROGRESS";
    if (await save({ status: next })) onUpdated();
  }

  const label = inProgress ? "終了にする" : "進行中に戻す";

  return (
    <>
      <button
        type="button"
        disabled={submitting}
        className="rounded border px-2 py-1 disabled:opacity-50"
        onClick={handleClick}
      >
        {submitting ? "保存中…" : label}
      </button>
      {error && <p className="mt-1 text-red-500">{error}</p>}
    </>
  );
}
