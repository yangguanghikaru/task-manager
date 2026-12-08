"use client";

import Link from "next/link";
import type { TaskLinkRow } from "./task-detail-types";

// 別のタスクの S3 へのリンク（同じタブで移る。S2 の「詳細を開く」と同じ）
export default function TaskLink({ task }: { task: TaskLinkRow }) {
  return (
    <Link
      href={`/tasks/${task.id}`}
      className="min-w-0 break-all text-blue-600 underline"
    >
      {task.title}
    </Link>
  );
}
