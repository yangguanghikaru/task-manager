# ADR-007: ORM に Prisma を使う

- ステータス：採用

## 背景

SQLite のデータを、TypeScript から安全に読み書きする手段を決める必要があった。

## 検討した選択肢

- Drizzle（SQL に近く軽量だが、学習資料が少ない）
- Prisma

## 決定

ORM に Prisma を使う。バージョンは ADR-013 のとおり 7 系に固定する。

## 理由

スキーマ定義からテーブルと型を生成でき、Salesforce のオブジェクト定義に近い感覚で扱える。情報量も多い。

## 影響

- スキーマは prisma/schema.prisma に書き、マイグレーションで DB に反映する
- Prisma 7 では SQLite のドライバーアダプターを自分で指定する
- 将来 Prisma 8 に移行する場合は、ADR-013 を見直す
