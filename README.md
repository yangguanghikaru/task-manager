# Task Manager

Notion で行っていたタスク管理を置き換える、個人用のタスク管理アプリ。
1名利用・ローカル専用。Salesforce 構築案件の依頼、確認、対応記録の管理を想定している。

> 状態：開発中（M2 完了）。実在の顧客名・業務データは含まない（サンプルデータのみ）。

## 解決したい課題

共用の Notion では、プロジェクトごとに分けて見られず、依頼の確認や過去の対応も追いにくかった。
課題と設計の詳細は [要件定義書](docs/requirements.md) にまとめている。

## 技術

Next.js（App Router）/ TypeScript / Route Handler / SQLite / Prisma 7 / Tailwind CSS / Vitest / ESLint / Prettier

設計判断は [ADR](docs/adr/README.md) に、データ設計は [ER 図](docs/er.md)、画面設計は [画面設計](docs/screens.md) に記録している。

## セットアップ

Node.js 24（LTS）が必要。

    npm install
    copy .env.example .env
    npx prisma generate
    npx prisma migrate deploy
    npx prisma db seed
    npm run dev

http://localhost:3000/ を開く（今日の画面）。

## 開発状況

- [x] M0 準備
- [x] M1 タスクの登録と一覧
- [x] M2 今日の画面と絞り込み
- [ ] M3 対応記録
- [ ] M4 添付
- [ ] M5 検索と技術タグ
- [ ] M6 完了報告
- [ ] M7 仕上げ
