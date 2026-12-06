"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import Markdown from "@/components/Markdown";
import { formatDateJa, formatDateTimeJa, getTodayInTokyo } from "@/lib/date";
import {
  TASK_KIND_LABELS,
  TASK_STATUS_LABELS,
  type TaskKindValue,
} from "@/lib/labels";
import {
  hideEmptyTemplateSections,
  isRecordBodyBlank,
} from "@/lib/record-template";
import type { TodayTaskStatus } from "@/lib/today-tasks";
import { formatConfirmDate } from "../TaskDetailPanel";
import type { TaskRow } from "../TasksView";
import RecordBodyEditor from "./RecordBodyEditor";
import RecordDeleteButton from "./RecordDeleteButton";
import RecordForm from "./RecordForm";
import TaskDeleteButton from "./TaskDeleteButton";
import TaskEditForm from "./TaskEditForm";

// 修正元タスクと、このタスクの修正の1件（GET /api/tasks/[id] は、この3つだけ返す）
type TaskLinkRow = { id: number; title: string; status: TodayTaskStatus };

// GET /api/tasks/[id] が返すタスクのうち、S3 で使う項目（S2 の TaskRow に、詳細だけで出す項目を足したもの）。
// PATCH /api/tasks/[id] も同じ形を返す
export type TaskDetail = TaskRow & {
  requestedDate: string | null;
  sourceUrl: string | null;
  fixOf: TaskLinkRow | null; // 修正元タスク
  fixes: TaskLinkRow[]; // このタスクの修正（新しい順）
};

// GET /api/tasks/[id]/records が返す記録の1件（POST と PATCH /api/records/[id] が返す記録も同じ形）
export type RecordRow = {
  id: number;
  body: string;
  createdAt: string;
  editedAt: string | null; // 編集したときだけ入る
};

type LoadResult =
  | { ok: true; task: TaskDetail; records: RecordRow[]; today: string }
  | { ok: false; error: string };

// API からデータを取得する（S1 の loadTodayData と同じ形）。
// 注意：res.json() の結果に型をつけるのは、この関数の中だけにする。
// ここは型のチェックが効かない境目なので、API の返す項目を変えたら、ここの型も合わせて直す
async function loadTaskDetail(id: string): Promise<LoadResult> {
  const [taskRes, recordsRes] = await Promise.all([
    fetch(`/api/tasks/${encodeURIComponent(id)}`),
    fetch(`/api/tasks/${encodeURIComponent(id)}/records`),
  ]);
  // id が不正（400）か、タスクが存在しない（404）
  if ([taskRes, recordsRes].some((r) => r.status === 400 || r.status === 404)) {
    return { ok: false, error: "タスクが見つかりません" };
  }
  if (!taskRes.ok || !recordsRes.ok) {
    return { ok: false, error: "データの取得に失敗しました" };
  }
  const task: TaskDetail = await taskRes.json();
  const records: RecordRow[] = await recordsRes.json();
  // 「今日」は、データを取得するたびに、ブラウザで現在時刻から求める（S1 と同じ）
  return { ok: true, task, records, today: getTodayInTokyo(new Date()) };
}

export default function TaskDetailView() {
  const { id } = useParams<{ id: string }>();
  // どの id の結果かも持つ。別のタスクへ移ったとき、前のタスクの内容を出さないため
  const [loaded, setLoaded] = useState<{
    id: string;
    result: LoadResult;
  } | null>(null);
  // 項目を編集しているタスクの id（null なら表示中）。
  // タスクの id で持つのは、編集中にリンクで別のタスクへ移ったとき、そのタスクを編集中にしないため
  const [editingId, setEditingId] = useState<number | null>(null);

  useEffect(() => {
    // すばやく移動したとき、古い返事が新しい結果を上書きしないように捨てる（S2 と同じ）
    let ignore = false;
    loadTaskDetail(id).then((result) => {
      if (!ignore) setLoaded({ id, result });
    });
    return () => {
      ignore = true;
    };
  }, [id]);

  if (loaded === null || loaded.id !== id) {
    return <p className="p-8">読み込み中…</p>;
  }
  const { result } = loaded;
  if (!result.ok) {
    return <p className="p-8 text-red-500">{result.error}</p>;
  }

  const { task, records, today } = result;

  // 追加した記録を、一覧の先頭に足す（一覧は取り直さない。API が作った記録を返すので、DB と同じになる）。
  // 送っている間に別のタスクへ移っていたら、そのタスクの一覧には足さない
  function handleAdded(record: RecordRow) {
    setLoaded((prev) =>
      prev?.result.ok && prev.result.task.id === task.id
        ? {
            ...prev,
            result: {
              ...prev.result,
              records: [record, ...prev.result.records],
            },
          }
        : prev,
    );
  }

  // 編集した記録を、API が返した記録で置き換える（一覧は取り直さない。並び順は createdAt なので変わらない）。
  // 送っている間に別のタスクへ移っていたら、何もしない（handleAdded と同じ）
  function handleUpdated(record: RecordRow) {
    setLoaded((prev) =>
      prev?.result.ok && prev.result.task.id === task.id
        ? {
            ...prev,
            result: {
              ...prev.result,
              records: prev.result.records.map((r) =>
                r.id === record.id ? record : r,
              ),
            },
          }
        : prev,
    );
  }

  // 項目を保存したら、API が返したタスクで置き換えて、表示に戻す（取り直さない）。
  // 送っている間に別のタスクへ移っていたら、何もしない（handleAdded と同じ）
  function handleTaskSaved(updated: TaskDetail) {
    setLoaded((prev) =>
      prev?.result.ok && prev.result.task.id === task.id
        ? { ...prev, result: { ...prev.result, task: updated } }
        : prev,
    );
    setEditingId((prev) => (prev === task.id ? null : prev));
  }

  // 削除した記録（404 でもうなかった記録も）を、一覧から外す（一覧は取り直さない）。
  // 送っている間に別のタスクへ移っていたら、何もしない（handleAdded と同じ）
  function handleDeleted(recordId: number) {
    setLoaded((prev) =>
      prev?.result.ok && prev.result.task.id === task.id
        ? {
            ...prev,
            result: {
              ...prev.result,
              records: prev.result.records.filter((r) => r.id !== recordId),
            },
          }
        : prev,
    );
  }

  return (
    <main className="p-8">
      <h1 className="mb-4 text-2xl font-bold">{task.title}</h1>

      {editingId === task.id ? (
        // key：別のタスクへ移ったら、そのタスクの値からフォームを作り直す。
        // 同じ <main> の中の RecordForm も key={task.id} なので、重ならないように "edit-" をつける
        // （同じ親の子で key が重なると、React が要素を取り違え、保存後にフォームが消えなかった）
        <TaskEditForm
          key={`edit-${task.id}`}
          task={task}
          onSaved={handleTaskSaved}
          onCancel={() => setEditingId(null)}
        />
      ) : (
        // 編集中は「削除」を出さない（編集中はこの側が出ないので、「削除」も出ない）
        <>
          <div className="mb-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEditingId(task.id)}
              className="rounded border px-4 py-1"
            >
              編集
            </button>
            {/* key：別のタスクへ移ったら、前のタスクのエラー文を残さない */}
            <TaskDeleteButton
              key={`delete-${task.id}`}
              taskId={task.id}
              projectId={task.projectId}
            />
          </div>
          <TaskItems task={task} today={today} />
        </>
      )}

      {task.fixes.length > 0 && (
        <section className="mb-8 max-w-2xl">
          <h2 className="mb-3 text-lg font-bold">このタスクの修正</h2>
          <ul>
            {/* API が返す順（新しい順）のまま並べる */}
            {task.fixes.map((fix) => (
              <li key={fix.id} className="flex gap-2 border-t py-1">
                <TaskLink task={fix} />
                <span className="shrink-0 text-gray-500">
                  {TASK_STATUS_LABELS[fix.status]}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <h2 className="mb-3 text-lg font-bold">対応記録</h2>
      {/* key：別のタスクへ移ったら、書きかけを捨てて、そのタスクの種類の型から作り直す */}
      <RecordForm
        key={task.id}
        taskId={task.id}
        kind={task.kind}
        onAdded={handleAdded}
      />
      {records.length === 0 ? (
        <p>まだ記録はありません</p>
      ) : (
        <ul className="max-w-3xl">
          {/* API が返す順（新しい順）のまま並べる */}
          {records.map((record) => (
            <RecordItem
              key={record.id}
              record={record}
              kind={task.kind}
              today={today}
              onUpdated={handleUpdated}
              onDeleted={() => handleDeleted(record.id)}
            />
          ))}
        </ul>
      )}
    </main>
  );
}

const UPDATE_DEFAULT_ERROR = "保存に失敗しました";

type UpdateResult =
  | { ok: true; record: RecordRow }
  | { ok: false; notFound: true }
  | { ok: false; notFound: false; error: string };

/**
 * 対応記録の本文を編集する送信の処理（PATCH /api/records/[id]）。
 * 注意：res.json() の結果に型をつけるのは、この関数の中だけにする（API の返す項目を変えたら、型も合わせて直す）
 */
async function updateRecord(id: number, body: string): Promise<UpdateResult> {
  try {
    const res = await fetch(`/api/records/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      // 本文は入力のまま送る（trim しない。追加と同じ）
      body: JSON.stringify({ body }),
    });
    if (res.status === 404) return { ok: false, notFound: true };
    if (!res.ok) {
      const result: { error?: string } = await res.json();
      return {
        ok: false,
        notFound: false,
        error: result.error ?? UPDATE_DEFAULT_ERROR,
      };
    }
    const record: RecordRow = await res.json();
    return { ok: true, record };
  } catch {
    // サーバーにつながらないときなど（fetch が例外を投げる）。返事が JSON でないときも、ここに来る
    return { ok: false, notFound: false, error: UPDATE_DEFAULT_ERROR };
  }
}

// 対応記録の1件。編集の状態と、削除に失敗したときのエラー文は、記録ごとに持つ（何件でも同時に編集できる）
function RecordItem({
  record,
  kind,
  today,
  onUpdated,
  onDeleted,
}: {
  record: RecordRow;
  kind: TaskKindValue;
  today: string;
  onUpdated: (record: RecordRow) => void;
  onDeleted: () => void;
}) {
  const [deleteError, setDeleteError] = useState("");
  // 編集中だけ、入力欄の本文を持つ（null なら表示中）
  const [draft, setDraft] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false); // 送っている間だけ true
  const [saveError, setSaveError] = useState("");

  function startEdit() {
    // 入力欄の初期値は、保存した本文そのまま（型には戻さない）
    setDraft(record.body);
    setPreview(false);
    setSaveError("");
  }

  async function handleSave() {
    // 型のまま、または空のときは保存できない（追加と同じ判定）
    if (draft === null || saving || isRecordBodyBlank(draft, kind)) return;
    setSaveError("");
    setSaving(true);
    const result = await updateRecord(record.id, draft);
    setSaving(false);
    if (result.ok) {
      setDraft(null);
      onUpdated(result.record);
    } else if (result.notFound) {
      // もうない記録は、一覧から外す（削除の 404 と同じ）
      onDeleted();
    } else {
      // 失敗したら、入力欄はそのまま
      setSaveError(result.error);
    }
  }

  return (
    <li className="mb-4 rounded border p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-sm text-gray-500">
          {formatDateTimeJa(record.createdAt, today)}
          {record.editedAt !== null && (
            <span className="ml-2">
              （編集 {formatDateTimeJa(record.editedAt, today)}）
            </span>
          )}
        </p>
        {/* 編集中は「編集」「削除」を出さない */}
        {draft === null && (
          <div className="flex gap-3">
            <button
              type="button"
              onClick={startEdit}
              className="text-sm text-blue-600"
            >
              編集
            </button>
            <RecordDeleteButton
              recordId={record.id}
              onDeleted={onDeleted}
              onError={setDeleteError}
            />
          </div>
        )}
      </div>

      {draft === null ? (
        // 修正の型で書かなかった見出しは、表示だけ隠す（保存した本文は変えない）
        <Markdown>{hideEmptyTemplateSections(record.body, kind)}</Markdown>
      ) : (
        <div>
          <RecordBodyEditor
            kind={kind}
            body={draft}
            onBodyChange={setDraft}
            preview={preview}
            onPreviewChange={setPreview}
          />
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || isRecordBodyBlank(draft, kind)}
              className="rounded bg-blue-600 px-4 py-1 text-white disabled:opacity-50"
            >
              {saving ? "保存中…" : "保存"}
            </button>
            {/* キャンセルは確認なしで表示に戻す。送っている間は押せない */}
            <button
              type="button"
              onClick={() => setDraft(null)}
              disabled={saving}
              className="rounded border px-4 py-1 disabled:opacity-50"
            >
              キャンセル
            </button>
          </div>
          {saveError && <p className="mt-2 text-red-500">{saveError}</p>}
        </div>
      )}

      {deleteError && <p className="mt-2 text-red-500">{deleteError}</p>}
    </li>
  );
}

// タスクの項目の一覧（表示）。「編集」を押すと、TaskEditForm に変わる
function TaskItems({ task, today }: { task: TaskDetail; today: string }) {
  const date = (value: string | null) =>
    value === null ? "—" : formatDateJa(value, today);

  return (
    <dl className="mb-8 max-w-2xl">
      <Item label="プロジェクト">{task.project.name}</Item>
      <Item label="ステータス">{TASK_STATUS_LABELS[task.status]}</Item>
      <Item label="種類">{TASK_KIND_LABELS[task.kind]}</Item>
      {/* 修正元は、種類が修正のとき（なければ「—」）か、修正元があるときに出す。
          種類を修正以外に変えても修正元は残るので、種類に関係なく出す（作者の決定） */}
      {(task.kind === "FIX" || task.fixOf !== null) && (
        <Item label="修正元">
          {task.fixOf === null ? (
            "—"
          ) : (
            <>
              <TaskLink task={task.fixOf} />
              {task.fixOf.status === "FINISHED" && "（完了）"}
            </>
          )}
        </Item>
      )}
      <Item label="担当者">
        {task.assignee.name}
        {!task.assignee.isMe && (
          <span className="ml-2 text-orange-600">依頼中</span>
        )}
      </Item>
      <Item label="依頼者">{task.requester?.name ?? "—"}</Item>
      <Item label="依頼日">{date(task.requestedDate)}</Item>
      <Item label="期日">{date(task.dueDate)}</Item>
      {/* 確認日は、他人に振ったタスクを確認する日なので、自分のタスクには出さない（S2 と同じ） */}
      {!task.assignee.isMe && (
        <Item label="確認日">{formatConfirmDate(task, today)}</Item>
      )}
      <Item label="依頼元URL">
        <SourceUrl url={task.sourceUrl} />
      </Item>
    </dl>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-2 border-t py-1">
      <dt className="w-24 shrink-0">{label}</dt>
      <dd className="min-w-0 break-all">{children}</dd>
    </div>
  );
}

// 別のタスクの S3 へのリンク（同じタブで移る。S2 の「詳細を開く」と同じ）
function TaskLink({ task }: { task: TaskLinkRow }) {
  return (
    <Link
      href={`/tasks/${task.id}`}
      className="min-w-0 break-all text-blue-600 underline"
    >
      {task.title}
    </Link>
  );
}

// 依頼元URL。http と https のときだけリンクにして、新しいタブで開く。
// API は URL の形を確かめずに保存するので、それ以外（javascript: など）は、リンクにせず文字で出す
function SourceUrl({ url }: { url: string | null }) {
  if (url === null) return "—";
  if (!/^https?:\/\//i.test(url)) return url;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="text-blue-600 underline"
    >
      {url}
    </a>
  );
}
