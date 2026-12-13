import type {
  ProjectCategoryValue,
  ProjectPhaseValue,
  ProjectStatusValue,
} from "@/lib/master-validation";
import type { TodayTaskStatus } from "@/lib/today-tasks";

// TaskKind（schema.prisma）と同じ値。Prisma の型は import せず、ここで定義する
export type TaskKindValue = "NEW" | "FIX" | "RESEARCH";

// 値の定義は master-validation.ts にある。画面から、表示名と一緒に読み込めるようにする
export type { ProjectStatusValue };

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

export const PROJECT_CATEGORY_LABELS: Record<ProjectCategoryValue, string> = {
  WORK: "業務",
  PERSONAL: "個人",
};

// プロジェクトのメモの見出し。個人のプロジェクトは顧客ではないので「メモ」と呼ぶ（ADR-027）。S7 の表示と編集フォームで使う
export function projectMemoLabel(category: ProjectCategoryValue): string {
  return category === "PERSONAL" ? "メモ" : "顧客メモ";
}

export const PROJECT_STATUS_LABELS: Record<ProjectStatusValue, string> = {
  IN_PROGRESS: "進行中",
  FINISHED: "終了",
};
