"use client";

import { useRef, useState, type FormEvent } from "react";
import { sendRequest } from "@/lib/request";
import { MIN_DATE } from "@/lib/date";
import { projectMemoLabel } from "@/lib/labels";
import type { ProjectDetail } from "./ProjectView";

const SAVE_ERROR = "保存に失敗しました";

/**
 * S7 の顧客メモ（個人のプロジェクトでは「メモ」）と次回ミーティング日の編集フォーム（S7 だけで使う）。
 * 変えていないときは保存を押せない。2回押しは ref で止める（S2 の TaskForm と同じ）。
 * 失敗したら、API のエラー文を赤字で出し、入力はそのまま残す
 */
export default function ProjectMemoEditor({
  project,
  onSaved,
  onCancel,
}: {
  project: ProjectDetail;
  onSaved: (project: ProjectDetail) => void;
  onCancel: () => void;
}) {
  const [memo, setMemo] = useState(project.memo);
  // 日付の欄の値。空文字は「決まっていない」（送るときは null にする）
  const [meetingDate, setMeetingDate] = useState(project.nextMeetingDate ?? "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false); // 送っている間だけ true（表示に使う）
  const savingRef = useRef(false); // 同じく送っている間だけ true（2回目を止める判定に使う）

  const nextMeetingDate = meetingDate === "" ? null : meetingDate;
  const changed =
    memo !== project.memo || nextMeetingDate !== project.nextMeetingDate;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // state（saving）は、同じ tick の2回目の呼び出しではまだ false のまま（再描画の前なので）で間に合わないので、ref で止める
    if (savingRef.current || !changed) return;
    setError("");
    savingRef.current = true;
    setSaving(true);
    // 注意：PATCH の返事の型（ProjectDetail）は、sendRequest に渡すところだけでつける
    // （API の返す項目を変えたら、sendRequest に渡す型も合わせて直す）
    // メモは入力のまま送る（trim しない。Markdown の先頭の字下げに意味があるため）
    const result = await sendRequest<ProjectDetail>(
      `/api/projects/${project.id}`,
      {
        method: "PATCH",
        body: { memo, nextMeetingDate },
        defaultError: SAVE_ERROR,
      },
    );
    savingRef.current = false;
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    // 成功でも返事がない（204）と、表示を置き換えられないので失敗にする（今の API は 200 でプロジェクトを返すので、起きない）
    if (result.data === null) {
      setError(SAVE_ERROR);
      return;
    }
    onSaved(result.data);
  }

  return (
    <form onSubmit={handleSubmit} className="mb-8 flex flex-col gap-3">
      <label className="flex flex-col gap-1">
        <span className="font-bold">次回ミーティング</span>
        <input
          type="date"
          value={meetingDate}
          min={MIN_DATE}
          onChange={(e) => setMeetingDate(e.target.value)}
          className="w-48 rounded border bg-white px-2 py-1 text-black"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-bold">
          {projectMemoLabel(project.category)}（Markdown）
        </span>
        <textarea
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
          rows={10}
          className="rounded border bg-white px-2 py-1 font-mono text-base text-black md:text-sm"
        />
      </label>
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={!changed || saving}
          className="rounded border px-4 py-1 disabled:opacity-50"
        >
          {saving ? "保存中…" : "保存"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="rounded border px-4 py-1 disabled:opacity-50"
        >
          キャンセル
        </button>
      </div>
      {error && <p className="text-red-500">{error}</p>}
    </form>
  );
}
