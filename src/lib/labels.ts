import type { ProjectPhaseValue } from "@/lib/master-validation";
import type { TodayTaskStatus } from "@/lib/today-tasks";

// TaskKind（schema.prisma）と同じ値。Prisma の型は import せず、ここで定義する
export type TaskKindValue = "NEW" | "FIX" | "RESEARCH";

// ProjectStatus（schema.prisma）と同じ値
export type ProjectStatusValue = "IN_PROGRESS" | "FINISHED";

// 画面に出す日本語の名前（docs/requirements.md の5章）
export const TASK_STATUS_LABELS: Record<TodayTaskStatus, string> = {
  NOT_STARTED: "未着手",
  IN_PROGRESS: "進行中",
  PENDING_CONFIRMATION: "確認待ち",
  FINISHED: "完了",
};

export const TASK_KIND_LABELS: Record<TaskKindValue, string> = {
  NEW: "新規",
  FIX: "修正",
  RESEARCH: "調査",
};

export const PROJECT_PHASE_LABELS: Record<ProjectPhaseValue, string> = {
  INITIAL_BUILD: "初期構築",
  MAINTENANCE: "保守",
  ENHANCEMENT: "機能追加",
};

export const PROJECT_STATUS_LABELS: Record<ProjectStatusValue, string> = {
  IN_PROGRESS: "進行中",
  FINISHED: "終了",
};
