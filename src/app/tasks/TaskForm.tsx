"use client";

import { useEffect, useState, type FormEvent } from "react";
import { MIN_YEAR } from "@/lib/date";

// 日付入力で選べる最小の日付（例："2000-01-01"）。API の入力チェックと同じ下限にする
const MIN_DATE = `${MIN_YEAR}-01-01`;

const OPTIONS_ERROR = "選択肢の取得に失敗しました";

type Option = { id: number; name: string };

// POST /api/tasks が返すタスクのうち、親に渡す項目
export type CreatedTask = { id: number; projectId: number };

type Props = {
  initialProjectId: number | null; // 最初に選んでおくプロジェクト。null なら選ばない
  onCreated: (task: CreatedTask) => void;
  onCancel: () => void;
};

export default function TaskForm({
  initialProjectId,
  onCreated,
  onCancel,
}: Props) {
  const initialProject =
    initialProjectId === null ? "" : String(initialProjectId);
  const [projects, setProjects] = useState<Option[]>([]);
  const [people, setPeople] = useState<Option[]>([]);
  const [title, setTitle] = useState("");
  const [projectId, setProjectId] = useState(initialProject);
  const [assigneeId, setAssigneeId] = useState(""); // 空のとき = 自分（API の初期値）
  const [dueDate, setDueDate] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false); // 登録を送っている間だけ true

  // 選択肢（プロジェクトと人）を、最初に1回だけ読み込む
  useEffect(() => {
    async function loadOptions() {
      const [p, q] = await Promise.all([
        fetch("/api/projects?status=IN_PROGRESS"),
        fetch("/api/people"),
      ]);
      if (!p.ok || !q.ok) {
        setError(OPTIONS_ERROR);
        return;
      }
      setProjects(await p.json());
      setPeople(await q.json());
      // 画面を移動しても state は残る（ADR-017）ので、前回の取得失敗の表示だけを消す
      setError((prev) => (prev === OPTIONS_ERROR ? "" : prev));
    }
    loadOptions();
  }, []);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return; // 送っている間の2回目（Enter など）は無視する
    setError("");

    // TODO: 送るデータを作る
    const payload: Record<string, unknown> = {
      title,
      projectId: Number(projectId),
    };
    if (assigneeId !== "") {
      payload.assigneeId = Number(assigneeId);
    }
    if (dueDate !== "") {
      payload.dueDate = dueDate;
    }

    setSubmitting(true);
    try {
      // TODO: fetch で POST する
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      // TODO: 失敗したら error に入れて終了。成功したら入力欄を最初の状態に戻して onCreated() を呼ぶ
      if (!res.ok) {
        const result = await res.json();
        setError(result.error ?? "登録に失敗しました");
        return;
      } else {
        const created: CreatedTask = await res.json();
        setTitle("");
        setProjectId(initialProject);
        setAssigneeId("");
        setDueDate("");
        onCreated(created);
      }
    } catch {
      // サーバーにつながらないときなど（fetch が例外を投げる）
      setError("登録に失敗しました");
    } finally {
      setSubmitting(false);
    }
  }

  const inputClass = "rounded border bg-white px-2 py-1 text-black";

  return (
    <div className="mb-6">
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <input
          className={inputClass}
          placeholder="タイトル"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />

        <select
          className={inputClass}
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
        >
          <option value="">プロジェクトを選択</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          className={inputClass}
          value={assigneeId}
          onChange={(e) => setAssigneeId(e.target.value)}
        >
          <option value="">担当者：自分</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <input
          className={inputClass}
          type="date"
          min={MIN_DATE}
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
        />

        <button
          type="submit"
          disabled={submitting}
          className="rounded bg-blue-600 px-4 py-1 text-white disabled:opacity-50"
        >
          {submitting ? "登録中…" : "登録"}
        </button>

        <button
          type="button"
          className="rounded border px-4 py-1"
          onClick={onCancel}
        >
          キャンセル
        </button>
      </form>

      {error && <p className="mt-2 text-red-500">{error}</p>}
    </div>
  );
}
