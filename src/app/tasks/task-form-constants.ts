import { MIN_YEAR } from "@/lib/date";

// タスクの登録フォーム（S2 の TaskForm）と編集フォーム（S3 の TaskEditForm）で共通の定数

// 日付入力で選べる最小の日付（例："2000-01-01"）。API の入力チェックと同じ下限にする
export const MIN_DATE = `${MIN_YEAR}-01-01`;

// 選択肢（プロジェクト・人・修正元のタスク）を読み込めなかったときの文
export const OPTIONS_ERROR = "選択肢の取得に失敗しました";
