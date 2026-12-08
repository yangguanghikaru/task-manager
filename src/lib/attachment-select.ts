// 添付を返すときの項目と並び。記録を返す API（3つ）と、添付の API で共通にする
import type { Prisma } from "@/generated/prisma/client";

// 返す項目。path（保存した名前）は返さない
export const ATTACHMENT_SELECT = {
  id: true,
  fileName: true,
  mimeType: true,
  size: true,
  createdAt: true,
} as const;

// 記録に添付の一覧をつける（古い順。同じなら id の古い順）
export const RECORD_INCLUDE = {
  attachments: {
    select: ATTACHMENT_SELECT,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  },
} satisfies Prisma.RecordInclude;
