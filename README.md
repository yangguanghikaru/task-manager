# Task Manager

[![CI](https://github.com/yangguanghikaru/task-manager/actions/workflows/ci.yml/badge.svg)](https://github.com/yangguanghikaru/task-manager/actions/workflows/ci.yml)

Salesforce の構築案件で、共用の Notion では追いきれなかった「依頼の確認」と「過去の対応」を管理するための、個人用のタスク管理アプリ。
自分の困りごとを10の課題に整理し、要件定義から設計・実装・公開まで行った個人開発。1名利用で、PC を切っていてもスマホから使えるように、Vercel に公開している（作者だけがログインできる）。

![今日の画面](docs/screenshots/s1-today.png)

## 課題と、このアプリでの方法

| 困っていたこと                                             | このアプリでの方法                                                                   |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 人に頼んだ仕事の確認を追いにくい                           | 確認する日が来た依頼を「今日の画面」に出す。日を決めていなければ、期日の7日前に出す  |
| 過去の対応（原因と対処）を見返せない                       | 対応記録を Markdown で残し、検索と技術タグで顧客をまたいで探せる                     |
| 進捗報告に何を書くべきか分かりにくい                       | 前回の報告のあとに動いたタスクを集め、そのまま貼れる報告文を作る                     |
| 会社以外の予定とタスクを並べて見られない                   | 個人のタスクを Google カレンダーに書き、予定を今日の画面に出す                       |
| 外出先や PC を切っているときに、タスクを登録・変更できない | Vercel と Turso に置き、ログインを二重にして、スマホからも自分だけが使えるようにした |

10の課題すべてと、選んだ方法・理由は [設計のまとめ](docs/design-notes.md) にある。

## 工夫した点

- **推測で決めた設計を、実際の使い方に合わせて改めた。** 進捗報告は、はじめ「依頼者別」に設計していた。実際の報告のしかたを確かめると「プロジェクトごと、日の途中にも」だったので、作る前に改めた（[ADR-023](docs/adr/023-progress-report-by-project.md)）。
- **外部 API の失敗で、本体の保存を止めない。** Google カレンダーへの同期は、保存の応答を返したあとに行う。タスクの id を予定に持たせ、あれば更新、なければ作成にして、何度実行しても重ならないようにした（[ADR-028](docs/adr/028-google-calendar-sync.md)）。
- **判定を純粋な関数に分けて、テストしやすくした。** 振り分け・検索・報告文などを DB や画面から切り離した。テストは全体で 856 件あり、GitHub Actions で push のたびに実行している（[ADR-018](docs/adr/018-filter-on-client.md)）。
- **守りを1つに頼らない。** 公開版は、Vercel のログインとアプリの Google ログインの二重にした。アプリの中でも、入口と API の1つずつの2か所で確かめ、確認を付け忘れた API があればテストが落ちる（[ADR-029](docs/adr/029-publish-on-vercel.md)）。
- **同時に動いても、予定を二重に作らない。** クラウドでは同じアプリが同時に複数動くので、同期の前に DB で期限つきのロックを取る。「読んでから書く」形では10本のうち3〜8本が同時に取れてしまうことを確かめ、1つの UPDATE で取る形にした（[ADR-029](docs/adr/029-publish-on-vercel.md)）。

## 技術

Next.js（App Router）/ TypeScript / Route Handler / SQLite・Turso / Prisma 7 / Vercel（Functions・Blob）/ Tailwind CSS / Vitest / GitHub Actions

## 動かし方

Node.js 24（LTS）が必要。

    npm install
    copy .env.example .env
    npx prisma generate
    npx prisma migrate deploy
    npx prisma db seed
    npm run dev

http://localhost:3000/ を開く。Mac・Linux では、2行目を `cp .env.example .env` にする。
seed で架空のサンプルデータが入る。Google カレンダー連携は設定しなくても動く。
自分の PC では、ログインなしで動く。公開版は作者専用なので、画面は下のスクリーンショットで紹介する。

## 画面

画面のタスクと予定は、すべて架空のサンプル。

タスク一覧：プロジェクトや担当者で絞り込み、要点を横のパネルで読む。

![タスク一覧と詳細パネル](docs/screenshots/s2-tasks.png)

検索：タイトルと対応記録から、完了したタスクも含めて探す。

![検索結果](docs/screenshots/s4-search.png)

進捗報告：プロジェクトごとの報告文を作り、コピーする。

![進捗報告](docs/screenshots/s5-report.png)

<details>
<summary>ほかの画面（タスク詳細・プロジェクト・設定）</summary>

タスク詳細：対応記録を残す。本文のキーワードから技術タグの候補を出す。

![タスク詳細](docs/screenshots/s3-task-detail.png)

プロジェクト：顧客メモと次回ミーティング日を、未完了のタスクと一緒に見る。

![プロジェクト](docs/screenshots/s7-project.png)

設定：技術タグの候補を出すためのキーワードを管理する。

![設定（技術タグ）](docs/screenshots/s6-settings.png)

</details>

## 文書

| 文書                                    | 内容                                                    |
| --------------------------------------- | ------------------------------------------------------- |
| [設計のまとめ](docs/design-notes.md)    | 課題ごとの選択と理由、工夫した点、今後の課題            |
| [要件定義書](docs/requirements.md)      | 課題、機能、データ、対象外にしたこと                    |
| [ADR](docs/adr/README.md)               | 設計判断の記録（29 件。退けた案と理由も書いている）     |
| [画面設計](docs/screens.md)             | 画面ごとの項目と動き                                    |
| [ER 図](docs/er.md)                     | データの構造                                            |
| [開発と運用の手順](docs/development.md) | Google 連携の設定、バックアップ、祝日の取り込み、注意点 |
