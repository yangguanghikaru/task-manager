# Task Manager（個人用タスク管理アプリ）

Notion のタスク管理を置き換える、個人開発のアプリ。1名利用。Vercel に公開していて、作者だけがログインできる（ADR-029）。手元（ローカル）は開発用で、ログインなしで動く。
作者は Salesforce の実務経験があり、Web開発は学習中。課題の整理から要件定義・設計・実装まで、筋道を説明できるものにすることが目的。

## 正とする文書

- `docs/requirements.md`（要件定義書）と `docs/adr/`（設計判断の記録）を正とする。
- 文書と食い違う提案・実装が必要になったら、勝手に進めず、先に食い違いを報告する。
- 要件が曖昧なときは、実装せず、「必要性・MVPに含めるか・将来対応でよいか」を質問する。
- 対象外の機能（Slack連携、優先度の項目など）は、提案も実装もしない。

## 技術

Next.js 16（App Router）+ TypeScript / Route Handler / SQLite（公開版は Turso）/ Prisma **7系** / Tailwind CSS / Vitest / ESLint + Prettier / パッケージ管理は npm。

- Prisma は 7 系に固定（ADR-013）。8 系へ上げない。設定ファイルは `prisma7.config.ts`。
- Prisma Client は `src/lib/prisma.ts` の共有インスタンスを使う。型は `@/generated/prisma/client` から読み込む。
- 開発環境は Windows（PowerShell）。

## コマンド

- `npm run dev` / `npm run lint` / `npm run format` / `npm run format:check`
- `npx prisma migrate dev --name <名前>` / `npx prisma db seed`
- テスト：`npm test`

## 守ること

- 実在の顧客名・人名・業務データを、コードにも文書にも入れない（ADR-005）。サンプルは、一目で架空と分かる名前にする。
- 本物のデータは公開版だけにある。手元の DB は開発用で、手元では Google と連携しない（ADR-029）。
- スキーマを変えたら、push の前に `npm run migrate-cloud` を流す（Vercel の build では、マイグレーションを流さない）。
- `.env`、`*.db`、`src/generated/` はコミットしない。
- **コミットは、作者が「コミットして」と指示したときだけ行う。push は作者が行う。**
- 日付だけの項目は、`"YYYY-MM-DD"` の文字列で持つ（ADR-015）。「今日」の日付は、日本時間で生成する関数を1か所に作って使う。
- 入力チェックは API で行う（SQLite は enum の値や外部キーを DB 側で十分に守らないため）。
- `route.ts` は薄く保ち、判定や計算のロジックは `src/lib/` に関数として切り出して、テストできるようにする。
- 新しい GET の Route Handler には、先頭で `await connection()` を書く（ADR-017）。
- `route.ts` の GET・POST などは、`export const GET = withAuth(async function GET(…) { … })` の形で包む（ログインの確認。ADR-029。包み忘れはテストで落ちる）。
- 複数の画面で使う部品は `src/components/` に置く。1つの画面だけで使う部品は、その画面のフォルダー（例：`src/app/tasks/`）に置く。

## 進め方

- 変更の前に、何をするか短く計画を述べる。1回の変更は小さくする。
- 長いコードを、説明なしで大量に生成しない。設計判断が必要なときは、選択肢とトレードオフを示し、決めるのは作者に任せる（ADRにする候補なら、そう指摘する）。
- 説明は日本語で行う。Web固有の用語は初出で定義し、可能なら Salesforce の概念に対応づける。
- 完了を報告する前に、`npm run lint` と `npm run format:check`（テストがあれば `npm test` も）を通す。
- 作業のあと、`docs/dev-log/YYYY-MM-DD.md` に作業メモを追記する。Git には入れない。手元だけに残す。形式は次のとおり。
  - やったこと／変更したファイル／判断と理由／未解決・気になった点／次にやること

## Git の操作

- 確認のコマンド（git status、git diff、git log）は、いつ実行してもよい
  - git diff と git log は --no-pager をつけて実行する
- git add と git commit は、作者が「コミットして」と指示したときだけ実行する。指示に書かれたファイル名とコミットメッセージのとおりにする
  - add はファイル名を1つずつ指定する。`git add .`、`git add -A`、`git commit -a` は使わない
  - パスに `[` `]` があるときは `':(literal)パス'` と書く
  - commit の前に `git --no-pager diff --staged --stat` を実行し、指示にないファイルが入っていたら、commit せずに止めて報告する
  - commit のあとに `git --no-pager log --oneline -3` と `git status` を実行し、出力を加工せずに貼る
- 次のコマンドは実行しない：git push、reset、restore、checkout、stash、rebase、commit --amend、履歴を書き換えるコマンド（filter-repo など）
- 作業の報告の最後に、git status と git --no-pager diff --stat の出力を、加工せずにコードブロックで貼る

## ビルド

- npm run build は、開発サーバー（npm run dev）と同じ .next フォルダーを使う。開発サーバーが動いている間に実行すると、開発サーバーが不安定になる
- build が必要なときは、実行する前に作者へ「開発サーバーを止めてください」と依頼し、止めたという返事を待ってから実行する
