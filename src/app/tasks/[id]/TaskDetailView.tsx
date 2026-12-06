"use client";

import { useParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import Markdown from "@/components/Markdown";
import { formatDateJa, formatDateTimeJa, getTodayInTokyo } from "@/lib/date";
import {
  TASK_KIND_LABELS,
  TASK_STATUS_LABELS,
  type TaskKindValue,
} from "@/lib/labels";
import { hideEmptyTemplateSections } from "@/lib/record-template";
import { formatConfirmDate } from "../TaskDetailPanel";
import type { TaskRow } from "../TasksView";
import RecordDeleteButton from "./RecordDeleteButton";
import RecordForm from "./RecordForm";

// GET /api/tasks/[id] が返すタスクのうち、S3 で使う項目（S2 の TaskRow に、詳細だけで出す項目を足したもの）
type TaskDetail = TaskRow & {
  requestedDate: string | null;
  sourceUrl: string | null;
};

// GET /api/tasks/[id]/records が返す記録の1件（POST が返す記録も同じ形）
export type RecordRow = { id: number; body: string; createdAt: string };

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
  const date = (value: string | null) =>
    value === null ? "—" : formatDateJa(value, today);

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

      <dl className="mb-8 max-w-2xl">
        <Item label="プロジェクト">{task.project.name}</Item>
        <Item label="ステータス">{TASK_STATUS_LABELS[task.status]}</Item>
        <Item label="種類">{TASK_KIND_LABELS[task.kind]}</Item>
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
              onDeleted={() => handleDeleted(record.id)}
            />
          ))}
        </ul>
      )}
    </main>
  );
}

// 対応記録の1件。削除に失敗したときのエラー文は、記録ごとに持ち、記録の下に出す
function RecordItem({
  record,
  kind,
  today,
  onDeleted,
}: {
  record: RecordRow;
  kind: TaskKindValue;
  today: string;
  onDeleted: () => void;
}) {
  const [deleteError, setDeleteError] = useState("");

  return (
    <li className="mb-4 rounded border p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-sm text-gray-500">
          {formatDateTimeJa(record.createdAt, today)}
        </p>
        <RecordDeleteButton
          recordId={record.id}
          onDeleted={onDeleted}
          onError={setDeleteError}
        />
      </div>
      {/* 修正の型で書かなかった見出しは、表示だけ隠す（保存した本文は変えない） */}
      <Markdown>{hideEmptyTemplateSections(record.body, kind)}</Markdown>
      {deleteError && <p className="mt-2 text-red-500">{deleteError}</p>}
    </li>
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
