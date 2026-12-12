# Task Manager

Notion で行っていたタスク管理を置き換える、個人用のタスク管理アプリ。
1名利用・ローカル専用。Salesforce 構築案件の依頼、確認、対応記録の管理を想定している。

> 状態：開発中（M1〜M6 完了）。実在の顧客名・業務データは含まない（サンプルデータのみ）。

## 解決したい課題

共用の Notion では、プロジェクトごとに分けて見られず、依頼の確認や過去の対応も追いにくかった。
課題と設計の詳細は [要件定義書](docs/requirements.md) にまとめている。

## スクリーンショット

今日の画面：朝、今日やることが1画面で分かる。確認日を過ぎた依頼を見落とさない。

![今日の画面](docs/screenshots/s1-today.png)

タスク一覧と詳細パネル：見たい単位に絞って、要点だけを一覧で読む。

![タスク一覧と詳細パネル](docs/screenshots/s2-tasks.png)

設定（プロジェクト）：タスクで選ぶプロジェクトと人のマスタを管理する。

![設定（プロジェクト）](docs/screenshots/s6-settings.png)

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

`copy .env.example .env` は Windows（PowerShell・コマンドプロンプト）の書き方。Mac・Linux では `cp .env.example .env` とする。

seed は、架空の人とプロジェクトを入れる。サンプルのタスク10件は、タスクが1件もないときだけ入れる。タスクの日付は、seed を実行した日から数える。

http://localhost:3000/ を開く（今日の画面）。

## 開発環境の注意

- **テスト：** Windows では、`npm test` をドライブ文字が大文字のパス（`C:\…`）から実行する。小文字の `c:\…`（VS Code のターミナルでなることがある）や、Git Bash の `/c/…` からだと、Vitest がテストの前に失敗する。
- **Prisma Studio：** `npx prisma studio` だけでは起動しない（Prisma 7.10.1 が `.env` の `file:./dev.db` の形に対応していないため）。DB の場所を、`/` 区切りの絶対パスで渡す。Windows では、ドライブ文字を除いて書く形で起動を確かめた。

      npx prisma studio --url "file:///<リポジトリまでのパス>/dev.db"

- **開発サーバー：** 変えたファイルを取り込まず、古いコードのまま動くことがある。そのときは `npm run dev` を起動し直す。
- **別の DB で動かす：** `DATABASE_URL` を環境変数で指定する。`.env` の値より優先される。`*.db` は `.gitignore` で除外されている。

      # PowerShell（開発サーバーを止めてから、同じターミナルで続けて実行する）
      $env:DATABASE_URL = "file:./demo.db"
      npx prisma migrate deploy   # DB がなければ作り、テーブルを作る
      npx prisma db seed          # サンプルのデータを入れる
      npm run dev

      # PowerShell で dev.db に戻す（開発サーバーを止めてから）
      Remove-Item Env:DATABASE_URL
      npm run dev

      # Mac・Linux
      DATABASE_URL=file:./demo.db npm run dev

## バックアップ

DB（`dev.db`）と添付のフォルダ（`uploads/`）を、別の場所へ複製する（ADR-012）。週1回、手動で行う。

1. `.env` に `BACKUP_DIR` を書く。複製先の親フォルダで、リポジトリの外の場所にする（例は `.env.example`）
2. リポジトリの直下で実行する

       npm run backup

`<BACKUP_DIR>/<日本時間の YYYYMMDD-HHmm>/` に、`dev.db` と `uploads/` が複製される。古いバックアップは消さないので、手で消す。

戻すときは、開発サーバーを止めてから、複製した `dev.db` と `uploads/` を、リポジトリの直下に戻す。

## 開発状況

- [x] M0 準備
- [x] M1 タスクの登録と一覧
- [x] M2 今日の画面と絞り込み
- [x] M3 対応記録
- [x] M4 添付
- [x] M5 検索と技術タグ
- [x] M6 進捗報告
- [ ] M7 仕上げ
