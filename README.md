# Task Manager

[![CI](https://github.com/yangguanghikaru/task-manager/actions/workflows/ci.yml/badge.svg)](https://github.com/yangguanghikaru/task-manager/actions/workflows/ci.yml)

Notion で行っていたタスク管理を置き換える、個人用のタスク管理アプリ。
1名利用・ローカル専用。Salesforce 構築案件の依頼、確認、対応記録の管理を想定している。

> 状態：MVP 完成（M1〜M7 完了、2026-12-12）。MVP のあとに、プロジェクトの画面（S7）を追加（2026-12-12）。実在の顧客名・業務データは含まない（サンプルデータのみ）。

## 解決したい課題

共用の Notion では、プロジェクトごとに分けて見られず、依頼の確認や過去の対応も追いにくかった。
課題と設計の詳細は [要件定義書](docs/requirements.md) にまとめている。

要件定義書 2章の課題（C1〜C7）ごとに、選んだ方法と理由をまとめる。

| 課題                                                                   | 選んだ方法                                                                                                                                                                            | 理由                                                                                                                                                                                                 | ADR                                                                                                                                                                                                       |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1：説明が一覧に収まらず読めない                                       | 一覧には要点だけを出し、詳細は横の詳細パネルに出す（F5）。パネルには最新の対応記録の抜粋も出す。                                                                                      | 長文を表の列に入れていたことが原因だったため。                                                                                                                                                       | —                                                                                                                                                                                                         |
| C2：絞り込みが難しい                                                   | 顧客とプロジェクトを1つにまとめて、プロジェクト単位で見られるようにした。一覧は未完了だけを初期表示し、プロジェクト・ステータス・担当者・依頼者・技術タグ・期日で絞り込む（F1・F4）。 | Salesforce 構築は1社1プロジェクトのため、別のテーブルにする利点が小さい。絞り込みは画面の側の関数で行い、状態は URL だけに持つ（関数を Prisma なしでテストでき、URL の共有や「戻る」が使えるため）。 | [ADR-002](docs/adr/002-merge-customer-project.md)・[ADR-018](docs/adr/018-filter-on-client.md)・[ADR-019](docs/adr/019-url-as-single-source.md)                                                           |
| C3：振られたタスクと振ったタスクを区別できない                         | 担当者・依頼者は人のマスタから選ぶ。「依頼中」は担当者が自分以外かで判定し、確認日が空なら期日の7日前を確認する日として今日の画面に出す。                                             | 名前の表記揺れを防ぎ、同じ事実を2か所（担当者とステータス）で持って矛盾させないため。確認日を入れなかった依頼が、期日の当日まで表示されないのを防ぐため。                                            | [ADR-010](docs/adr/010-person-master.md)・[ADR-011](docs/adr/011-derive-delegated-status.md)・[ADR-016](docs/adr/016-auto-follow-up-date.md)                                                              |
| C4：過去の対応（原因・対処）を見返せない                               | タスクごとに Markdown で対応記録を残し、修正タスクから元のタスクへ移れるようにした。タイトルと記録を検索でき、技術タグで顧客をまたいで分類して、同じタグのタスクを出す。              | Markdown は全文検索でき、部分一致（LIKE）は1名分のデータ量なら十分速いため。タグの候補は、内容を外部へ送らずに作れて、なぜ出たかを説明できるキーワードの一致で出す。                                 | [ADR-003](docs/adr/003-markdown-and-attachments.md)・[ADR-009](docs/adr/009-like-search.md)・[ADR-020](docs/adr/020-keep-fix-of-on-kind-change.md)・[ADR-024](docs/adr/024-tag-suggestion-by-keywords.md) |
| C5：プロジェクトごとの進捗報告で、何を報告すべきか把握しにくい         | プロジェクトごとに、完了で未報告のタスクと、前回の報告のあとに記録を書いた未完了のタスクをまとめ、報告文をコピーする。プロジェクトに「最後に報告した日時」を持つ。                    | 実際の報告のしかた（Slack で、プロジェクトごとに、その日の進捗を報告する。日の途中にも報告する）に合わせるため。推測にもとづいた依頼者別の完了報告は、これで置き換えた。                             | [ADR-023](docs/adr/023-progress-report-by-project.md)（[ADR-006](docs/adr/006-completion-report-by-requester.md) を置き換え）                                                                             |
| C6：優先順位が見えない                                                 | 優先度の項目は持たず、今日の画面の「期日未設定」で見えるようにする（F3）。                                                                                                            | 原因は期日未設定で、優先度は使った経験がなく必要だという根拠が弱いため。この課題は推測のままなので、実際の困りごとと合うかを使いながら確認する。                                                     | [ADR-014](docs/adr/014-defer-priority-field.md)                                                                                                                                                           |
| C7：顧客の情報（どんな企業か・連絡先・次の打ち合わせ）の置き場所がない | プロジェクトの画面（S7）に、Markdown の顧客メモ1つと次回ミーティング日を持たせ、未完了のタスクと一緒に見る。次回ミーティング日は、今日の画面にも7日先まで出す（F16）。                | 連絡先や企業の概要を別々の項目にすると入力が重くなるため、メモは自由記述1つにし、「今日」の画面で使う日付だけを項目にした。連絡先は個人情報なので、業務データを入れるのは上長の確認のあとにする。    | —                                                                                                                                                                                                         |

## スクリーンショット

画面のデータはサンプル（demo.db）で、URL は example.com の架空のもの。

今日の画面：朝、今日やることが1画面で分かる。確認日を過ぎた依頼を見落とさない。近い日のプロジェクトのミーティングも出す。

![今日の画面](docs/screenshots/s1-today.png)

タスク一覧と詳細パネル：見たい単位に絞って、要点だけを一覧で読む。

![タスク一覧と詳細パネル](docs/screenshots/s2-tasks.png)

タスク詳細：対応記録を Markdown で残す。タイトルと対応記録に含まれるキーワードから技術タグの候補を出し、同じタグのタスクを下に出す。

![タスク詳細](docs/screenshots/s3-task-detail.png)

検索結果：タイトルと対応記録を探す。完了したタスクも含め、一致した語を強調する。

![検索結果](docs/screenshots/s4-search.png)

進捗報告：プロジェクトごとに、完了で未報告のタスクと、前回の報告のあとに記録を書いたタスクを報告文にして、コピーする。

![進捗報告](docs/screenshots/s5-report.png)

設定（技術タグ）：タグごとに、候補を出すためのキーワードを管理する。

![設定（技術タグ）](docs/screenshots/s6-settings.png)

プロジェクトの画面：顧客メモ（Markdown）と次回ミーティング日を、未完了のタスクと一緒に見る。メモはその場で編集する。

![プロジェクト](docs/screenshots/s7-project.png)

## 工夫した点

- **検索：** Prisma 7.10.1 の SQLite では `contains` が `%` と `_` をエスケープしないことを、DB で試して確かめた。DB の LIKE で候補を絞ってから、アプリの関数で本当に語を含むかを確かめ直す形にした（[ADR-009](docs/adr/009-like-search.md) の追記）。
- **技術タグの候補：** AI で振り分ける案もあったが、タスクの内容を外部へ送らない方針（[ADR-004](docs/adr/004-local-only.md)）に合わせ、タグごとのキーワードの一致で候補を出し、押したときだけ付ける形にした（[ADR-024](docs/adr/024-tag-suggestion-by-keywords.md)）。
- **進捗報告：** 推測で決めていた「依頼者別の完了報告」（[ADR-006](docs/adr/006-completion-report-by-requester.md)）を、実際の報告のしかた（Slack で、プロジェクトごとに、日の途中にも）を確かめて、プロジェクトごとの進捗報告に置き換えた（[ADR-023](docs/adr/023-progress-report-by-project.md)）。
- **添付：** 拡張子や送られた type は送る側で変えられるので、ファイルの先頭のバイトで種類を判定する。まとめて添付するときは、一部だけ保存されないよう、全部を確かめてから保存する（[ADR-022](docs/adr/022-attachment-type-by-magic-bytes.md)）。
- **テストしやすい形：** 判定や並べ替え（今日の画面の振り分け、一覧の絞り込み、検索、報告文など）は、Prisma を import しない `src/lib/` の関数にして Vitest でテストし（584 件）、Route Handler は薄く保った。関数を DB なしでテストできるため（[ADR-018](docs/adr/018-filter-on-client.md)）。
- **画面の状態は URL だけに持つ：** タスク一覧の絞り込みや選択中のタスクは、URL だけに持ち、useState に写さない。同じ事実を1か所に置いて画面と URL のずれを防ぎ、URL の共有や「戻る」も使えるため（[ADR-019](docs/adr/019-url-as-single-source.md)）。
- **自動チェック：** push のたびに GitHub Actions でテスト・lint・型チェックを自動で実行する（`.github/workflows/ci.yml`）。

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

## 祝日の取り込み

内閣府「国民の祝日」の CSV を取りに行き、DB の祝日（Holiday）を全件の洗い替えで保存する（[ADR-025](docs/adr/025-holiday-import-batch.md)）。期日が祝日のタスクを、前の営業日から今日の画面に出すために使う（[ADR-026](docs/adr/026-due-on-holiday-shows-from-previous-business-day.md)）。

手で実行するときは、リポジトリの直下で実行する。

    npm run import-holidays

成功すると「祝日を n 件取り込みました（YYYY-MM-DD〜YYYY-MM-DD）」と出る。失敗したときは理由を出して終了コード 1 で終わり、DB は変わらない。

月1回、Windows のタスク スケジューラから `scripts/import-holidays.bat` を起動する。出力は `logs/import-holidays.log` に日時つきで追記される。登録の手順：

1. タスク スケジューラで「基本タスクの作成」を選ぶ
2. トリガーは「毎月」にする（日にちと時刻は、PC を使っている時間にする）
3. 操作は「プログラムの開始」にして、`scripts/import-holidays.bat` を、リポジトリの場所からのフルパスで指定する

翌年の祝日は、内閣府が前年の2月に CSV へ載せる（2028 年の分は 2027 年2月）。月1回取り込むので、載った月のうちに DB に入る。

戻すときは、開発サーバーを止めてから、複製した `dev.db` と `uploads/` を、リポジトリの直下に戻す。

## 開発状況

- [x] M0 準備
- [x] M1 タスクの登録と一覧
- [x] M2 今日の画面と絞り込み
- [x] M3 対応記録
- [x] M4 添付
- [x] M5 検索と技術タグ
- [x] M6 進捗報告
- [x] M7 仕上げ
- [x] MVP のあと：プロジェクトの画面と顧客メモ（S7）

## 今後の課題

- C6（優先順位が見えない）は、会話からの推測のままである。期日未設定の可視化で足りるかを、使いながら確かめる（[要件定義書](docs/requirements.md) の2章・9章）。
- 3章の成功基準（G1〜G4）は仮の数値で、まだ測っていない。業務で使い始めてから測る。
- 技術タグを AI で振り分ける案は、タスクの内容を外部へ送ることになるため見送った（[ADR-004](docs/adr/004-local-only.md)・[ADR-024](docs/adr/024-tag-suggestion-by-keywords.md)）。業務データで使えるかの確認と合わせて考える。
- ナレッジ機能は、最小版（タスク詳細の「同じ技術タグのタスク」）だけを作った。続きを作るかは、使ってから判断する（要件定義書 9章）。
- 顧客メモ（S7）に業務データ（連絡先など）を入れるのは、上長に業務データでの利用を確認したあとにする（[要件定義書](docs/requirements.md) の5章・9章）。
