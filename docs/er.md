# ER図

要件定義書 5章のデータ項目を図にしたもの。GitHub 上では図として表示される。スキーマ（prisma/schema.prisma）を変えたら、この図も更新する。

```mermaid
erDiagram
  Project ||--o{ Task : "has"
  Person ||--o{ Task : "assignee"
  Person |o--o{ Task : "requester"
  Task |o--o{ Task : "fixOf"
  Task ||--o{ Record : "has"
  Record ||--o{ Attachment : "has"
  Task }o--o{ Tag : "tagged"

  Project {
    Int id PK
    String name UK
    ProjectPhase phase
    String plName "任意"
    ProjectStatus status
    DateTime lastReportedAt "任意"
    String memo "顧客メモ"
    String nextMeetingDate "任意。YYYY-MM-DD"
    ProjectCategory category
    DateTime createdAt
    DateTime updatedAt
  }
  Person {
    Int id PK
    String name UK
    Boolean isMe
    DateTime createdAt
    DateTime updatedAt
  }
  Task {
    Int id PK
    String title
    Int projectId FK
    TaskStatus status
    Int assigneeId FK
    Int requesterId FK "任意"
    String requestedDate "任意・YYYY-MM-DD"
    String dueDate "任意・YYYY-MM-DD"
    String followUpDate "任意・YYYY-MM-DD"
    TaskKind kind
    Int fixOfId FK "任意"
    String sourceUrl "任意"
    Boolean reported
    DateTime completedAt "任意"
    DateTime createdAt
    DateTime updatedAt
  }
  Record {
    Int id PK
    Int taskId FK
    String body
    DateTime createdAt
    DateTime editedAt "任意"
  }
  Attachment {
    Int id PK
    Int recordId FK
    String fileName
    String mimeType
    String path
    Int size
    DateTime createdAt
  }
  Tag {
    Int id PK
    String name UK
    String keywords "改行でつなぐ"
    DateTime createdAt
    DateTime updatedAt
  }
  Holiday {
    String date PK "YYYY-MM-DD"
    String name
    DateTime importedAt
  }
  GoogleAccount {
    Int id PK "常に 1"
    String refreshToken "任意"
    String scope "任意"
    DateTime connectedAt "任意"
    DateTime invalidAt "任意"
    String calendarId "任意"
    DateTime lastSyncAt "任意"
    String lastSyncError "任意"
    String syncLockOwner "任意"
    DateTime syncLockUntil "任意"
  }
```

- この図は、今のスキーマ（prisma/schema.prisma）と同じである。モデルはすべて実装した（Project・Person・Task は M1、Record は M3、Attachment は M4、Tag は M5 で追加した）。Project の memo・nextMeetingDate は、S7 のために 2026-12-12 に追加した。Project の category（業務／個人）は 2026-12-13 に追加した（ADR-027）。Holiday は 2026-12-13 に追加した（ADR-025）。ほかのテーブルとはつながらない。GoogleAccount は 2026-12-19 に追加した（ADR-028）。ほかのテーブルとはつながらない。
- 「任意」と書いた項目は省略できる（null を許す）。それ以外は必須。UK は重複を許さない項目。
- Project の memo（顧客メモ）は、空文字が初期値。連絡先などの個人情報を含むので、業務データを入れるのは上長に確認したあと。
- 日付だけの項目（requestedDate・dueDate・followUpDate・nextMeetingDate・Holiday の date）は "YYYY-MM-DD" 形式の文字列で持つ（ADR-015）。
- ProjectPhase・ProjectStatus・ProjectCategory・TaskStatus・TaskKind は選択肢（enum）。値は `prisma/schema.prisma` を参照。
