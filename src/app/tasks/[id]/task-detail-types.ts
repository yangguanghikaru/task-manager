import type { TodayTaskStatus } from "@/lib/today-tasks";
import type { TaskRow } from "../TasksView";

// 修正元タスクと、このタスクの修正の1件（GET /api/tasks/[id] は、この3つだけ返す）
export type TaskLinkRow = {
  id: number;
  title: string;
  status: TodayTaskStatus;
};

// タスクに付いている技術タグの1件（GET /api/tasks/[id] と、タグの付け外しの API が返す形）
export type TaskTagRow = { id: number; name: string };

// GET /api/tags の1件（候補と、手で足す選択欄に使う）
export type TagMasterRow = { id: number; name: string; keywords: string[] };

// GET /api/tasks/[id] が返すタスクのうち、S3 で使う項目（S2 の TaskRow に、詳細だけで出す項目を足したもの）。
// PATCH /api/tasks/[id] も同じ形を返す
export type TaskDetail = TaskRow & {
  requestedDate: string | null;
  sourceUrl: string | null;
  fixOf: TaskLinkRow | null; // 修正元タスク
  fixes: TaskLinkRow[]; // このタスクの修正（新しい順）
  tags: TaskTagRow[]; // 技術タグ（id の順）
};
