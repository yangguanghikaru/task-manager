import Link from "next/link";
import type { ReactNode } from "react";
import { formatDateJa } from "@/lib/date";
import { TASK_KIND_LABELS } from "@/lib/labels";
import { FOLLOW_UP_LEAD_DAYS, getConfirmDate } from "@/lib/today-tasks";
import LatestRecord from "./LatestRecord";
import TaskStatusSelect from "./TaskStatusSelect";
import type { TaskRow } from "./TasksView";

// 右：選択中のタスクの詳細（変えられるのはステータスだけ）
export default function TaskDetailPanel({
  task,
  today,
  onStatusUpdated,
}: {
  task: TaskRow | null;
  today: string;
  onStatusUpdated: (task: TaskRow) => void;
}) {
  if (task === null) {
    return <p className="mb-6">タスクを選んでください</p>;
  }

  return (
    <section className="mb-6 rounded border p-3">
      <h2 className="mb-2 font-bold">{task.title}</h2>
      <dl className="text-sm">
        <Item label="プロジェクト">{task.project.name}</Item>
        <Item label="担当者">
          {task.assignee.name}
          {!task.assignee.isMe && (
            <span className="ml-2 text-orange-600">依頼中</span>
          )}
        </Item>
        <Item label="依頼者">{task.requester?.name ?? "—"}</Item>
        <Item label="期日">
          {task.dueDate === null ? "—" : formatDateJa(task.dueDate, today)}
        </Item>
        {/* 確認日は、他人に振ったタスクを確認する日なので、自分のタスクには出さない */}
        {!task.assignee.isMe && (
          <Item label="確認日">{formatConfirmDate(task, today)}</Item>
        )}
        <Item label="ステータス">
          {/* key：別のタスクを選んだら、エラーの表示などを消すために作り直す */}
          <TaskStatusSelect
            key={task.id}
            task={task}
            onUpdated={onStatusUpdated}
          />
        </Item>
        <Item label="種類">{TASK_KIND_LABELS[task.kind]}</Item>
      </dl>
      <div className="border-t py-1">
        <h3 className="mb-1 text-sm">最新の記録</h3>
        {/* key：別のタスクを選んだら作り直し、前のタスクの記録を出さない */}
        <LatestRecord
          key={task.id}
          taskId={task.id}
          kind={task.kind}
          today={today}
        />
      </div>
      {/* S3 へ移る（同じタブ）。「戻る」で、URL に持たせた S2 の絞り込みと選択に戻れる（ADR-019） */}
      <Link
        href={`/tasks/${task.id}`}
        className="mt-2 inline-block text-sm text-blue-600 underline"
      >
        詳細を開く
      </Link>
    </section>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-2 border-t py-1">
      <dt className="w-20 shrink-0">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

// 他人に振ったタスクの確認日。空なら期日から計算した日を出す（ADR-016）。S3 のタスク詳細でも使う
export function formatConfirmDate(task: TaskRow, today: string): string {
  const confirm = getConfirmDate(task);
  if (confirm === null) return "—";
  if (confirm.source === "followUp") return formatDateJa(confirm.date, today);
  return `${formatDateJa(confirm.date, today)}（期日の${FOLLOW_UP_LEAD_DAYS}日前）`;
}
