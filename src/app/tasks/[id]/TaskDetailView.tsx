"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { getTodayInTokyo } from "@/lib/date";
import { TASK_STATUS_LABELS } from "@/lib/labels";
import type { AttachmentRow, RecordRow } from "../record-types";
import RecordForm from "./RecordForm";
import RecordItem from "./RecordItem";
import TaskDeleteButton from "./TaskDeleteButton";
import type { TagMasterRow, TaskDetail, TaskTagRow } from "./task-detail-types";
import TaskEditForm from "./TaskEditForm";
import TaskHeader from "./TaskHeader";
import TaskItems from "./TaskItems";
import TaskLink from "./TaskLink";
import RelatedTasks from "./RelatedTasks";
import TaskTags from "./TaskTags";

type LoadResult =
  | {
      ok: true;
      task: TaskDetail;
      records: RecordRow[];
      allTags: TagMasterRow[]; // GET /api/tags（技術タグの候補と、手で足す選択欄に使う）
      today: string;
    }
  | { ok: false; error: string };

// API からデータを取得する（S1 の loadTodayData と同じ形）。
// 注意：res.json() の結果に型をつけるのは、この関数の中だけにする。
// ここは型のチェックが効かない境目なので、API の返す項目を変えたら、ここの型も合わせて直す
async function loadTaskDetail(id: string): Promise<LoadResult> {
  try {
    const [taskRes, recordsRes, tagsRes] = await Promise.all([
      fetch(`/api/tasks/${encodeURIComponent(id)}`),
      fetch(`/api/tasks/${encodeURIComponent(id)}/records`),
      fetch("/api/tags"),
    ]);
    // id が不正（400）か、タスクが存在しない（404）
    if (
      [taskRes, recordsRes].some((r) => r.status === 400 || r.status === 404)
    ) {
      return { ok: false, error: "タスクが見つかりません" };
    }
    if (!taskRes.ok || !recordsRes.ok || !tagsRes.ok) {
      return { ok: false, error: "データの取得に失敗しました" };
    }
    const task: TaskDetail = await taskRes.json();
    const records: RecordRow[] = await recordsRes.json();
    const allTags: TagMasterRow[] = await tagsRes.json();
    // 「今日」は、データを取得するたびに、ブラウザで現在時刻から求める（S1 と同じ）
    return {
      ok: true,
      task,
      records,
      allTags,
      today: getTodayInTokyo(new Date()),
    };
  } catch {
    // サーバーにつながらないときなど。返事が JSON でないときも、ここに来る（LatestRecord と同じ）
    return { ok: false, error: "データの取得に失敗しました" };
  }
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
    return <p className="p-4 md:p-8">読み込み中…</p>;
  }
  const { result } = loaded;
  if (!result.ok) {
    return <p className="p-4 md:p-8 text-danger">{result.error}</p>;
  }

  const { task, records, allTags, today } = result;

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

  // 添付した分を、その記録の添付の後ろに足す（一覧は取り直さない）。本文などほかの項目は、今の画面のまま。
  // 記録をまるごと置き換えないのは、添付を送っている間に本文を編集して保存したとき、古い本文に戻さないため。
  // すでに同じ id の添付があれば足さない（編集の保存の返事に、もう新しい添付が入っていることがあるため）。
  // 送っている間に別のタスクへ移っていたら、何もしない（handleAdded と同じ）
  function handleAttachmentsAdded(
    recordId: number,
    attachments: AttachmentRow[],
  ) {
    setLoaded((prev) =>
      prev?.result.ok && prev.result.task.id === task.id
        ? {
            ...prev,
            result: {
              ...prev.result,
              records: prev.result.records.map((r) => {
                if (r.id !== recordId) return r;
                const known = new Set(r.attachments.map((a) => a.id));
                const added = attachments.filter((a) => !known.has(a.id));
                return { ...r, attachments: [...r.attachments, ...added] };
              }),
            },
          }
        : prev,
    );
  }

  // 消した添付を、その記録の添付から外す（一覧は取り直さない）。本文などほかの項目は、今の画面のまま。
  // 送っている間に別のタスクへ移っていたら、何もしない（handleAdded と同じ）
  function handleAttachmentDeleted(recordId: number, attachmentId: number) {
    setLoaded((prev) =>
      prev?.result.ok && prev.result.task.id === task.id
        ? {
            ...prev,
            result: {
              ...prev.result,
              records: prev.result.records.map((r) =>
                r.id === recordId
                  ? {
                      ...r,
                      attachments: r.attachments.filter(
                        (a) => a.id !== attachmentId,
                      ),
                    }
                  : r,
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

  // タグを付け外ししたら、API が返したタグの一覧で置き換える（取り直さない）。
  // 送っている間に別のタスクへ移っていたら、何もしない（handleAdded と同じ）
  function handleTagsChanged(tags: TaskTagRow[]) {
    setLoaded((prev) =>
      prev?.result.ok && prev.result.task.id === task.id
        ? {
            ...prev,
            result: { ...prev.result, task: { ...prev.result.task, tags } },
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
    // 幅は S1 と同じ（中身が最大 1240px）
    <main className="mx-auto w-full max-w-[calc(1240px+4rem)] p-4 wrap-break-word md:p-8">
      {/* 編集中も、見出しは保存済みの値のまま出す */}
      <TaskHeader task={task} today={today} />

      {/* 1024px 以上は2列（左に対応記録、右に内容など）。それより狭いときは、HTML の順のまま1列 */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-y-12 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-x-[72px]">
        <section>
          <h2 className="mb-4 text-2xl font-bold">対応記録</h2>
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
            <ul>
              {/* API が返す順（新しい順）のまま並べる */}
              {records.map((record) => (
                <RecordItem
                  key={record.id}
                  record={record}
                  kind={task.kind}
                  today={today}
                  onUpdated={handleUpdated}
                  onAttachmentsAdded={(attachments) =>
                    handleAttachmentsAdded(record.id, attachments)
                  }
                  onAttachmentDeleted={(attachmentId) =>
                    handleAttachmentDeleted(record.id, attachmentId)
                  }
                  onDeleted={() => handleDeleted(record.id)}
                />
              ))}
            </ul>
          )}
        </section>

        <div className="flex flex-col gap-10">
          <section>
            <h2 className="mb-3 text-2xl font-bold">内容</h2>
            {editingId === task.id ? (
              // key：別のタスクへ移ったら、そのタスクの値からフォームを作り直す。
              // 同じ親の子で key が重なると、React が要素を取り違える（前に、保存後にフォームが消えなかった）ので、
              // このファイルの key には "edit-" などをつけて、部品を動かしても重ならないようにする
              <TaskEditForm
                key={`edit-${task.id}`}
                task={task}
                onSaved={handleTaskSaved}
                onCancel={() => setEditingId(null)}
              />
            ) : (
              // 編集中は「削除」を出さない（編集中はこの側が出ないので、「削除」も出ない）
              <>
                <TaskItems task={task} today={today} />
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingId(task.id)}
                    className="border px-4 py-1"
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
              </>
            )}
          </section>

          {/* 技術タグ（ADR-024）。編集中でも出す。
              key：別のタスクへ移ったら、前のタスクのエラー文や選んだタグを残さない */}
          <TaskTags
            key={`tags-${task.id}`}
            taskId={task.id}
            title={task.title}
            recordBodies={records.map((r) => r.body)}
            tags={task.tags}
            allTags={allTags}
            onChanged={handleTagsChanged}
          />

          {/* 同じ技術タグのタスク。このタスクにタグがなければ出さない。
              key：別のタスクへ移ったときと、タグを付け外ししたとき（付いているタグの id が変わったとき）に作り直して取り直す */}
          {task.tags.length > 0 && (
            <RelatedTasks
              key={`related-${task.id}-${task.tags.map((t) => t.id).join(",")}`}
              taskId={task.id}
            />
          )}

          {task.fixes.length > 0 && (
            <section>
              <h2 className="mb-3 text-2xl font-bold">このタスクの修正</h2>
              <ul>
                {/* API が返す順（新しい順）のまま並べる */}
                {task.fixes.map((fix) => (
                  <li key={fix.id} className="border-t py-[11px]">
                    <div className="font-bold">
                      <TaskLink task={fix} />
                    </div>
                    <p className="text-sm text-muted">
                      {TASK_STATUS_LABELS[fix.status]}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
