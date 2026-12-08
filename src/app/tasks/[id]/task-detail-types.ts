import type { TodayTaskStatus } from "@/lib/today-tasks";
import type { TaskRow } from "../TasksView";

// 修正元タスクと、このタスクの修正の1件（GET /api/tasks/[id] は、この3つだけ返す）
export type TaskLinkRow = {
  id: number;
  title: string;
  status: TodayTaskStatus;
};

// GET /api/tasks/[id] が返すタスクのうち、S3 で使う項目（S2 の TaskRow に、詳細だけで出す項目を足したもの）。
// PATCH /api/tasks/[id] も同じ形を返す
export type TaskDetail = TaskRow & {
  requestedDate: string | null;
  sourceUrl: string | null;
  fixOf: TaskLinkRow | null; // 修正元タスク
  fixes: TaskLinkRow[]; // このタスクの修正（新しい順）
};
