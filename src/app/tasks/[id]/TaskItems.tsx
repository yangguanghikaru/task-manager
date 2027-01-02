"use client";

import type { ReactNode } from "react";
import { formatDateJa } from "@/lib/date";
import { TASK_KIND_LABELS, TASK_STATUS_LABELS } from "@/lib/labels";
import { formatConfirmDate } from "@/lib/today-tasks";
import { isHttpUrl } from "@/lib/url";
import type { TaskDetail } from "./task-detail-types";
import TaskLink from "./TaskLink";

// タスクの項目の一覧（表示）。「編集」を押すと、TaskEditForm に変わる
export default function TaskItems({
  task,
  today,
}: {
  task: TaskDetail;
  today: string;
}) {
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
          <span className="ml-2 text-accent">依頼中</span>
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
      <dt className="w-24 shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 break-all">{children}</dd>
    </div>
  );
}

// 依頼元URL。http と https のときだけリンクにして、新しいタブで開く。
// API は URL の形を確かめずに保存するので、それ以外（javascript: など）は、リンクにせず文字で出す
function SourceUrl({ url }: { url: string | null }) {
  if (url === null) return "—";
  if (!isHttpUrl(url)) return url;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="text-accent underline"
    >
      {url}
    </a>
  );
}
