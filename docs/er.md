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
    String name
    String phase
    String plName
    String status
  }
  Person {
    Int id PK
    String name
    Boolean isMe
  }
  Task {
    Int id PK
    String title
    Int projectId FK
    Int assigneeId FK
    Int requesterId FK
    Int fixOfId FK
    String status
    String kind
    DateTime dueDate
    DateTime followUpDate
    String sourceUrl
    Boolean reported
    DateTime completedAt
  }
  Record {
    Int id PK
    Int taskId FK
    String body
    DateTime createdAt
  }
  Attachment {
    Int id PK
    Int recordId FK
    String fileName
    String mimeType
    String path
    Int size
  }
  Tag {
    Int id PK
    String name
  }
```
