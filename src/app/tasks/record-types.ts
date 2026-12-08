// 対応記録の型。S2（最新の記録の抜粋）と S3（記録の一覧）の両方で使うので、両方の親のフォルダーに置く

// 記録についている添付の1件（古い順に並ぶ）。中身は GET /api/attachments/[id] で取る
export type AttachmentRow = {
  id: number;
  fileName: string;
  mimeType: string;
  size: number; // バイト数
  createdAt: string;
};

// GET /api/tasks/[id]/records が返す記録の1件（POST と PATCH /api/records/[id] が返す記録も同じ形）
export type RecordRow = {
  id: number;
  body: string;
  createdAt: string;
  editedAt: string | null; // 編集したときだけ入る
  attachments: AttachmentRow[];
};
