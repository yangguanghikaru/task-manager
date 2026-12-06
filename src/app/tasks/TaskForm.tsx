"use client";

import { useEffect, useState, type FormEvent } from "react";
import { MIN_YEAR } from "@/lib/date";
import { TASK_KIND_LABELS } from "@/lib/labels";
import { FOLLOW_UP_LEAD_DAYS } from "@/lib/today-tasks";

// 日付入力で選べる最小の日付（例："2000-01-01"）。API の入力チェックと同じ下限にする
const MIN_DATE = `${MIN_YEAR}-01-01`;

const OPTIONS_ERROR = "選択肢の取得に失敗しました";

const INITIAL_KIND = "NEW"; // 種類の初期値（新規。API の初期値と同じ）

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
  const [people, setPeople] = useState<PersonOption[]>([]);
  const [tasks, setTasks] = useState<TaskOption[]>([]); // 修正元の選択肢（完了も含む全タスク）
  const [title, setTitle] = useState("");
  const [projectId, setProjectId] = useState(initialProject);
  const [kind, setKind] = useState<string>(INITIAL_KIND);
  const [fixOfId, setFixOfId] = useState(""); // 空のとき = 修正元なし
  const [assigneeId, setAssigneeId] = useState(""); // 空のとき = 自分（API の初期値）
  const [requesterId, setRequesterId] = useState(""); // 空のとき = 依頼者なし
  const [dueDate, setDueDate] = useState("");
  const [followUpDate, setFollowUpDate] = useState(""); // 担当者が他人のときだけ入力する
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false); // 登録を送っている間だけ true

  // 選択肢（プロジェクトと人と、修正元のタスク）を、最初に1回だけ読み込む。
  // 注意：res.json() の結果に型をつけるのは、ここだけにする（API の返す項目を変えたら、型も合わせて直す）
  useEffect(() => {
    async function loadOptions() {
      const [p, q, t] = await Promise.all([
        fetch("/api/projects?status=IN_PROGRESS"),
        fetch("/api/people"),
        fetch("/api/tasks?includeFinished=true"),
      ]);
      if (!p.ok || !q.ok || !t.ok) {
        setError(OPTIONS_ERROR);
        return;
      }
      setProjects(await p.json());
      setPeople(await q.json());
      const allTasks: TaskOption[] = await t.json();
      setTasks(allTasks);
      // 画面を移動しても state は残る（ADR-017）ので、前回の取得失敗の表示だけを消す
      setError((prev) => (prev === OPTIONS_ERROR ? "" : prev));
    }
    loadOptions();
  }, []);

  // 担当者の選択肢の値が、自分以外の人か（空の値は自分）
  function isOtherPerson(value: string): boolean {
    return people.some((p) => String(p.id) === value && !p.isMe);
  }

  // プロジェクトか種類を変えたら、修正元は「修正元なし」に戻す
  // （別のプロジェクトのタスクや、修正でない種類の修正元を送らないため）
  function handleProjectChange(value: string) {
    setProjectId(value);
    setFixOfId("");
  }

  function handleKindChange(value: string) {
    setKind(value);
    setFixOfId("");
  }

  // 修正元の選択肢：選んでいるプロジェクトのタスク（完了も含む）を、新しい順に並べる。
  // API は期日の順で返すので、ここで作成日時の降順（同じなら id の降順）に並べ直す
  const fixOfOptions =
    projectId === ""
      ? []
      : tasks
          .filter((t) => String(t.projectId) === projectId)
          .sort((a, b) =>
            a.createdAt === b.createdAt
              ? b.id - a.id
              : a.createdAt < b.createdAt
                ? 1
                : -1,
          );

  function handleAssigneeChange(value: string) {
    setAssigneeId(value);
    // 自分のタスクには確認日を送らない（API が 400 で弾く）ので、入力した値を消す
    if (!isOtherPerson(value)) setFollowUpDate("");
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return; // 送っている間の2回目（Enter など）は無視する
    setError("");

    // TODO: 送るデータを作る
    const payload: Record<string, unknown> = {
      title,
      projectId: Number(projectId),
      kind,
    };
    // 修正元は、種類が修正のときだけ送る（API は、修正以外では 400 で弾く）
    if (kind === "FIX" && fixOfId !== "") {
      payload.fixOfId = Number(fixOfId);
    }
    if (assigneeId !== "") {
      payload.assigneeId = Number(assigneeId);
    }
    if (requesterId !== "") {
      payload.requesterId = Number(requesterId);
    }
    if (dueDate !== "") {
      payload.dueDate = dueDate;
    }
    if (followUpDate !== "") {
      payload.followUpDate = followUpDate;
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
        setKind(INITIAL_KIND);
        setFixOfId("");
        setAssigneeId("");
        setRequesterId("");
        setDueDate("");
        setFollowUpDate("");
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
          onChange={(e) => handleProjectChange(e.target.value)}
        >
          <option value="">プロジェクトを選択</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <label className="flex flex-col gap-1">
          種類
          <select
            className={inputClass}
            value={kind}
            onChange={(e) => handleKindChange(e.target.value)}
          >
            {Object.entries(TASK_KIND_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>

        {kind === "FIX" && (
          <label className="flex flex-col gap-1">
            修正元
            <select
              className={inputClass}
              value={fixOfId}
              onChange={(e) => setFixOfId(e.target.value)}
            >
              <option value="">修正元なし</option>
              {fixOfOptions.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.status === "FINISHED" ? `${t.title}（完了）` : t.title}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="flex flex-col gap-1">
          担当者
          <select
            className={inputClass}
            value={assigneeId}
            onChange={(e) => handleAssigneeChange(e.target.value)}
          >
            <option value="">自分</option>
            {people
              .filter((p) => !p.isMe)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
        </label>

        {/* 依頼者に自分は選べない（S2 の依頼者の絞り込みと同じ） */}
        <label className="flex flex-col gap-1">
          依頼者
          <select
            className={inputClass}
            value={requesterId}
            onChange={(e) => setRequesterId(e.target.value)}
          >
            <option value="">依頼者なし</option>
            {people
              .filter((p) => !p.isMe)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          期日
          <input
            className={inputClass}
            type="date"
            min={MIN_DATE}
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
        </label>

        {isOtherPerson(assigneeId) && (
          <label className="flex flex-col gap-1">
            <span>
              確認日
              <span className="ml-2 text-xs">
                空なら期日の{FOLLOW_UP_LEAD_DAYS}日前
              </span>
            </span>
            <input
              className={inputClass}
              type="date"
              min={MIN_DATE}
              value={followUpDate}
              onChange={(e) => setFollowUpDate(e.target.value)}
            />
          </label>
        )}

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
