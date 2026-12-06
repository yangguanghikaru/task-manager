"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { MIN_YEAR } from "@/lib/date";
import { TASK_KIND_LABELS, TASK_STATUS_LABELS } from "@/lib/labels";
import { FOLLOW_UP_LEAD_DAYS } from "@/lib/today-tasks";
import type { TaskDetail } from "./TaskDetailView";

// 日付入力で選べる最小の日付。API の入力チェックと同じ下限にする（S2 の TaskForm と同じ）
const MIN_DATE = `${MIN_YEAR}-01-01`;

const OPTIONS_ERROR = "選択肢の取得に失敗しました";
const SAVE_ERROR = "保存に失敗しました";

type Option = { id: number; name: string };
type PersonOption = Option & { isMe: boolean };
// 修正元の選択肢に使う、GET /api/tasks が返すタスクの項目
type TaskOption = {
  id: number;
  title: string;
  projectId: number;
  status: string;
  createdAt: string;
};

type Options = {
  projects: Option[];
  people: PersonOption[];
  tasks: TaskOption[];
};

// フォームの値。select と input に合わせて、すべて文字列で持つ（空 = なし）
type FormValues = {
  title: string;
  projectId: string;
  kind: string;
  fixOfId: string;
  status: string;
  assigneeId: string;
  requesterId: string;
  requestedDate: string;
  dueDate: string;
  followUpDate: string;
  sourceUrl: string;
};

function toFormValues(task: TaskDetail): FormValues {
  return {
    title: task.title,
    projectId: String(task.projectId),
    kind: task.kind,
    fixOfId: task.fixOf === null ? "" : String(task.fixOf.id),
    status: task.status,
    assigneeId: String(task.assignee.id),
    requesterId: task.requester === null ? "" : String(task.requester.id),
    requestedDate: task.requestedDate ?? "",
    dueDate: task.dueDate ?? "",
    followUpDate: task.followUpDate ?? "",
    sourceUrl: task.sourceUrl ?? "",
  };
}

const toIdOrNull = (value: string) => (value === "" ? null : Number(value));

/**
 * PATCH で送る中身を作る。今の値（initial）から変えた項目だけを入れる（空なら、変えた項目はない）。
 * - title と sourceUrl は、前後の空白を除いて比べる（API が trim するため）
 * - 修正元は、種類が修正のときに変えたとき、またはプロジェクトを変えて空になったときだけ送る。
 *   種類を修正以外にしても、修正元の値は残す（作者の決定）ので、そのときは送らない
 */
function buildPatch(
  initial: FormValues,
  form: FormValues,
): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  if (form.title.trim() !== initial.title) patch.title = form.title;

  const projectChanged = form.projectId !== initial.projectId;
  if (projectChanged) patch.projectId = Number(form.projectId);
  if (form.kind !== initial.kind) patch.kind = form.kind;
  if (
    form.fixOfId !== initial.fixOfId &&
    (form.kind === "FIX" || (projectChanged && form.fixOfId === ""))
  ) {
    patch.fixOfId = toIdOrNull(form.fixOfId);
  }
  if (form.status !== initial.status) patch.status = form.status;
  if (form.assigneeId !== initial.assigneeId) {
    patch.assigneeId = Number(form.assigneeId);
  }
  if (form.requesterId !== initial.requesterId) {
    patch.requesterId = toIdOrNull(form.requesterId);
  }
  for (const key of ["requestedDate", "dueDate", "followUpDate"] as const) {
    if (form[key] !== initial[key]) patch[key] = form[key] || null;
  }
  const url = form.sourceUrl.trim();
  if (url !== initial.sourceUrl) patch.sourceUrl = url === "" ? null : url;
  return patch;
}

// タスクの項目の編集フォーム（S3 だけで使う）。送るのは、今の値から変えた項目だけ
export default function TaskEditForm({
  task,
  onSaved,
  onCancel,
}: {
  task: TaskDetail;
  onSaved: (task: TaskDetail) => void;
  onCancel: () => void;
}) {
  const [initial] = useState(() => toFormValues(task));
  const [form, setForm] = useState(initial);
  const [options, setOptions] = useState<Options | null>(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false); // 送っている間だけ true

  // 選択肢（プロジェクト・人・修正元のタスク）を、フォームを開いたときに1回だけ読み込む（S2 の TaskForm と同じ取り方）。
  // 注意：res.json() の結果に型をつけるのは、ここだけにする（API の返す項目を変えたら、型も合わせて直す）
  useEffect(() => {
    let ignore = false;
    async function loadOptions() {
      try {
        const [p, q, t] = await Promise.all([
          fetch("/api/projects?status=IN_PROGRESS"),
          fetch("/api/people"),
          fetch("/api/tasks?includeFinished=true"),
        ]);
        if (!p.ok || !q.ok || !t.ok) {
          if (!ignore) setError(OPTIONS_ERROR);
          return;
        }
        const projects: Option[] = await p.json();
        const people: PersonOption[] = await q.json();
        const tasks: TaskOption[] = await t.json();
        if (!ignore) setOptions({ projects, people, tasks });
      } catch {
        if (!ignore) setError(OPTIONS_ERROR);
      }
    }
    loadOptions();
    return () => {
      ignore = true;
    };
  }, []);

  if (options === null) {
    return (
      <div className="mb-8 max-w-2xl">
        {error ? <p className="text-red-500">{error}</p> : <p>読み込み中…</p>}
        <button
          type="button"
          onClick={onCancel}
          className="mt-2 rounded border px-4 py-1"
        >
          キャンセル
        </button>
      </div>
    );
  }

  // プロジェクトの選択肢は進行中だけ。今のプロジェクトが終了していたら、それも入れる
  const projectOptions = options.projects.some((p) => p.id === task.project.id)
    ? options.projects
    : [task.project, ...options.projects];

  // 担当者の選択肢の値が、自分以外の人か
  const isOtherPerson = (value: string) =>
    options.people.some((p) => String(p.id) === value && !p.isMe);

  // 修正元の選択肢：選んでいるプロジェクトのタスク（完了も含む。このタスク自身は外す）を、新しい順に並べる。
  // API は期日の順で返すので、作成日時の降順（同じなら id の降順）に並べ直す（S2 の TaskForm と同じ）
  const fixOfOptions = options.tasks
    .filter((t) => String(t.projectId) === form.projectId && t.id !== task.id)
    .sort((a, b) =>
      a.createdAt === b.createdAt
        ? b.id - a.id
        : a.createdAt < b.createdAt
          ? 1
          : -1,
    );

  const patch = buildPatch(initial, form);
  const changed = Object.keys(patch).length > 0;

  function update(values: Partial<FormValues>) {
    setForm((prev) => ({ ...prev, ...values }));
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting || !changed) return;
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const result: { error?: string } = await res.json();
        setError(result.error ?? SAVE_ERROR);
        return;
      }
      // 注意：PATCH の返事に型をつけるのは、ここだけにする（GET /api/tasks/[id] と同じ形）
      const updated: TaskDetail = await res.json();
      onSaved(updated);
    } catch {
      // サーバーにつながらないときなど。返事が JSON でないときも、ここに来る
      setError(SAVE_ERROR);
    } finally {
      setSubmitting(false);
    }
  }

  const inputClass = "rounded border bg-white px-2 py-1 text-black";

  return (
    <form
      onSubmit={handleSubmit}
      className="mb-8 flex max-w-2xl flex-col gap-3"
    >
      <Field label="タイトル">
        <input
          className={inputClass}
          value={form.title}
          onChange={(e) => update({ title: e.target.value })}
        />
      </Field>

      <Field label="プロジェクト">
        <select
          className={inputClass}
          value={form.projectId}
          // プロジェクトを変えたら、修正元は空に戻す（別のプロジェクトのタスクは選べないため）
          onChange={(e) => update({ projectId: e.target.value, fixOfId: "" })}
        >
          {projectOptions.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </Field>

      <Field label="種類">
        <select
          className={inputClass}
          value={form.kind}
          // 種類を修正以外にしても、修正元の値は残す（作者の決定）
          onChange={(e) => update({ kind: e.target.value })}
        >
          {Object.entries(TASK_KIND_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </Field>

      {form.kind === "FIX" && (
        <Field label="修正元">
          <select
            className={inputClass}
            value={form.fixOfId}
            onChange={(e) => update({ fixOfId: e.target.value })}
          >
            <option value="">修正元なし</option>
            {fixOfOptions.map((t) => (
              <option key={t.id} value={t.id}>
                {t.status === "FINISHED" ? `${t.title}（完了）` : t.title}
              </option>
            ))}
          </select>
        </Field>
      )}

      <Field label="ステータス">
        <select
          className={inputClass}
          value={form.status}
          onChange={(e) => update({ status: e.target.value })}
        >
          {Object.entries(TASK_STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </Field>

      <Field label="担当者">
        <select
          className={inputClass}
          value={form.assigneeId}
          onChange={(e) =>
            // 自分のタスクには確認日を送れない（API が 400 で弾く）ので、自分に変えたら確認日を空にする
            update(
              isOtherPerson(e.target.value)
                ? { assigneeId: e.target.value }
                : { assigneeId: e.target.value, followUpDate: "" },
            )
          }
        >
          {options.people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.isMe ? "自分" : p.name}
            </option>
          ))}
        </select>
      </Field>

      {/* 依頼者に自分は選べない（S2 の TaskForm と同じ） */}
      <Field label="依頼者">
        <select
          className={inputClass}
          value={form.requesterId}
          onChange={(e) => update({ requesterId: e.target.value })}
        >
          <option value="">依頼者なし</option>
          {options.people
            .filter((p) => !p.isMe)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
        </select>
      </Field>

      <Field label="依頼日">
        <input
          className={inputClass}
          type="date"
          min={MIN_DATE}
          value={form.requestedDate}
          onChange={(e) => update({ requestedDate: e.target.value })}
        />
      </Field>

      <Field label="期日">
        <input
          className={inputClass}
          type="date"
          min={MIN_DATE}
          value={form.dueDate}
          onChange={(e) => update({ dueDate: e.target.value })}
        />
      </Field>

      {isOtherPerson(form.assigneeId) && (
        <Field label="確認日">
          <input
            className={inputClass}
            type="date"
            min={MIN_DATE}
            value={form.followUpDate}
            onChange={(e) => update({ followUpDate: e.target.value })}
          />
          <span className="text-xs">空なら期日の{FOLLOW_UP_LEAD_DAYS}日前</span>
        </Field>
      )}

      <Field label="依頼元URL">
        <input
          className={inputClass}
          value={form.sourceUrl}
          onChange={(e) => update({ sourceUrl: e.target.value })}
        />
      </Field>

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={!changed || submitting}
          className="rounded bg-blue-600 px-4 py-1 text-white disabled:opacity-50"
        >
          {submitting ? "保存中…" : "保存"}
        </button>
        {/* キャンセルは確認なしで表示に戻す。送っている間は押せない */}
        <button
          type="button"
          onClick={onCancel}
          disabled={submitting}
          className="rounded border px-4 py-1 disabled:opacity-50"
        >
          キャンセル
        </button>
      </div>

      {error && <p className="text-red-500">{error}</p>}
    </form>
  );
}

// ラベル付きの欄（項目の一覧と同じく、ラベルを左に置く）
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex items-center gap-2">
      <span className="w-24 shrink-0">{label}</span>
      <span className="flex min-w-0 flex-1 flex-col">{children}</span>
    </label>
  );
}
