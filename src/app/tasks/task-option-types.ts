// タスクのフォームの選択肢の型。S2（登録の TaskForm）と S3（編集の TaskEditForm）の両方で使うので、両方の親のフォルダーに置く

export type Option = { id: number; name: string };
export type PersonOption = Option & { isMe: boolean };
// 修正元の選択肢に使う、GET /api/tasks が返すタスクの項目
export type TaskOption = {
  id: number;
  title: string;
  projectId: number;
  status: string;
  createdAt: string;
};
