"use client";

import Link from "next/link";
import TitleWave from "@/components/TitleWave";
import { formatDateJa } from "@/lib/date";
import { TASK_STATUS_LABELS } from "@/lib/labels";
import type { TaskDetail } from "./task-detail-types";

// タスク詳細の見出し：「今日へ戻る」、題名とステータスの札、波の線、期日・プロジェクト・担当
export default function TaskHeader({
  task,
  today,
}: {
  task: TaskDetail;
  today: string;
}) {
  return (
    <div className="mb-10">
      <Link
        href="/"
        className="inline-flex min-h-11 items-center font-bold text-accent"
      >
        今日へ戻る
      </Link>
      {/* PC は題名の右に札を置き、下の端をそろえる。スマホは題名の下に札を置く */}
      <div className="mt-2 flex flex-col items-start gap-3 md:flex-row md:items-end md:gap-5">
        <h1 className="max-w-full min-w-0 text-[28px] leading-tight md:text-[44px]">
          {task.title}
        </h1>
        <span className="shrink-0 bg-accent px-3 py-1 text-[15px] font-bold whitespace-nowrap text-background">
          {TASK_STATUS_LABELS[task.status]}
        </span>
      </div>
      <TitleWave />
      <div className="flex flex-wrap gap-x-6 gap-y-1 text-base text-muted">
        <span>
          {task.dueDate === null
            ? "期日なし"
            : `期日 ${formatDateJa(task.dueDate, today)}`}
        </span>
        <span className="min-w-0">{task.project.name}</span>
        <span className="min-w-0">
          担当 {task.assignee.name}
          {!task.assignee.isMe && (
            <span className="ml-2 text-accent">依頼中</span>
          )}
        </span>
      </div>
    </div>
  );
}
