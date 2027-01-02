"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { TASK_KIND_LABELS } from "@/lib/labels";
import { sendRequest } from "@/lib/request";
import { fixOfCandidates } from "@/lib/task-form";
import { FOLLOW_UP_LEAD_DAYS } from "@/lib/today-tasks";
import { MIN_DATE } from "@/lib/date";
import { OPTIONS_ERROR } from "./task-form-constants";
import type { Option, PersonOption, TaskOption } from "./task-option-types";

const CREATE_ERROR = "登録に失敗しました";

const INITIAL_KIND = "NEW"; // 種類の初期値（新規。API の初期値と同じ）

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
  const [submitting, setSubmitting] = useState(false); // 登録を送っている間だけ true（表示に使う）
  const submittingRef = useRef(false); // 同じく送っている間だけ true（2回目を止める判定に使う）

  // 選択肢（プロジェクトと人と、修正元のタスク）を、最初に1回だけ読み込む。
  // 注意：res.json() の結果に型をつけるのは、ここだけにする（API の返す項目を変えたら、型も合わせて直す）
  // サーバーにつながらないときと、返事が JSON でないときも、OPTIONS_ERROR を出す（S3 の TaskEditForm と同じ）
  useEffect(() => {
    async function loadOptions() {
      try {
        const [p, q, t] = await Promise.all([
          fetch("/api/projects?status=IN_PROGRESS"),
          fetch("/api/people"),
          fetch("/api/tasks?includeFinished=true"),
        ]);
        if (!p.ok || !q.ok || !t.ok) {
          setError(OPTIONS_ERROR);
          return;
        }
        // 3つとも読めてから入れる（途中で例外になったとき、一部だけ入らないように）
        const loadedProjects: Option[] = await p.json();
        const loadedPeople: PersonOption[] = await q.json();
        const allTasks: TaskOption[] = await t.json();
        setProjects(loadedProjects);
        setPeople(loadedPeople);
        setTasks(allTasks);
        // 画面を移動しても state は残る（ADR-017）ので、前回の取得失敗の表示だけを消す
        setError((prev) => (prev === OPTIONS_ERROR ? "" : prev));
      } catch {
        setError(OPTIONS_ERROR);
      }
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

  // 修正元の選択肢：選んでいるプロジェクトのタスク（完了も含む）を、新しい順に並べる（プロジェクトを選んでいなければ空）
  const fixOfOptions = fixOfCandidates(tasks, projectId);

  function handleAssigneeChange(value: string) {
    setAssigneeId(value);
    // 自分のタスクには確認日を送らない（API が 400 で弾く）ので、入力した値を消す
    if (!isOtherPerson(value)) setFollowUpDate("");
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // 送っている間の2回目（Enter など）は無視する。
    // state（submitting）は、同じ tick の2回目の呼び出しではまだ false のまま（再描画の前なので）で間に合わないので、ref で止める
    if (submittingRef.current) return;
    setError("");
    // 選ばないまま送ると projectId が 0 になり、API の文（id の形の誤り）では何を直すか分かりにくいので、先に止める
    if (projectId === "") {
      setError("プロジェクトを選んでください");
      return;
    }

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

    // ここまでに await はないので、1回目の呼び出しは、2回目より先にここで ref を true にする
    submittingRef.current = true;
    setSubmitting(true);
    // 注意：返事の型（CreatedTask）は、sendRequest に渡すところだけでつける（API の返す項目を変えたら、sendRequest に渡す型も合わせて直す）
    // sendRequest は例外を投げない（失敗も結果で返す）ので、try/finally なしで必ず次の行に来る
    const result = await sendRequest<CreatedTask>("/api/tasks", {
      method: "POST",
      body: payload,
      defaultError: CREATE_ERROR,
    });
    submittingRef.current = false;
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    // 成功でも返事がない（204）と、作ったタスクが分からないので失敗にする（今の API は 201 でタスクを返すので、起きない）
    if (result.data === null) {
      setError(CREATE_ERROR);
      return;
    }
    setTitle("");
    setProjectId(initialProject);
    setKind(INITIAL_KIND);
    setFixOfId("");
    setAssigneeId("");
    setRequesterId("");
    setDueDate("");
    setFollowUpDate("");
    onCreated(result.data);
  }

  const inputClass = "border bg-field px-2 py-1 text-foreground";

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

        <label className="flex flex-col gap-1 text-muted">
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
          <label className="flex flex-col gap-1 text-muted">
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

        <label className="flex flex-col gap-1 text-muted">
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
        <label className="flex flex-col gap-1 text-muted">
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

        <label className="flex flex-col gap-1 text-muted">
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
          <label className="flex flex-col gap-1 text-muted">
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
          className="bg-foreground px-4 py-1 text-background disabled:opacity-50"
        >
          {submitting ? "登録中…" : "登録"}
        </button>

        <button type="button" className="border px-4 py-1" onClick={onCancel}>
          キャンセル
        </button>
      </form>

      {error && <p className="mt-2 text-danger">{error}</p>}
    </div>
  );
}
