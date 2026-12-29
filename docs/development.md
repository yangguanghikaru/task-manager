# 開発と運用の手順

セットアップの基本は [README](../README.md) にある。ここには、任意の設定と、使い続けるための手順を書く。

## Google カレンダー連携（任意）

個人のプロジェクトのタスクを Google カレンダーに書き、メインのカレンダーの予定を今日の画面に出す（[ADR-028](adr/028-google-calendar-sync.md)）。使わなければ、設定しなくても動く。

作者の本物のデータは公開版で使うので、作者は公開版だけで連携し、手元では連携しない（同じカレンダーを、手元の古いデータで書き換えないため。[ADR-029](adr/029-publish-on-vercel.md)）。公開版で連携するときは、リダイレクト URI に「公開版のオリジン＋`/api/google/callback`」を登録し、手順4の3つを Vercel の環境変数に入れる。次は、手元で試すときの手順。

1. 連携に使う自分の Google アカウントで、[個人モードの作成画面](https://console.cloud.google.com/auth/overview/personal) を開く。個人モードは、作った本人のアカウントだけが使える設定で、審査は要らない（[Google のヘルプ](https://support.google.com/cloud/answer/15549945)）。既存の「外部」のプロジェクトからは変えられないので、新しく作る
2. プロジェクトと OAuth クライアントを一度に作る。クライアントの種類は「ウェブ アプリケーション」にし、承認済みのリダイレクト URI に `http://localhost:3000/api/google/callback` を登録する
3. 作ったプロジェクトで、Google Calendar API を有効にする
4. リポジトリの直下に `.env.local` を作り、`GOOGLE_CLIENT_ID`・`GOOGLE_CLIENT_SECRET`・`GOOGLE_REDIRECT_URI` の3つを書く（名前は `.env.example` にある）。`.env.local` は `.gitignore` で Git に入らない。クライアントの JSON をダウンロードしたときは、リポジトリの外に置く
5. 開発サーバーを起動し直し、設定の「Google カレンダー」タブ（`/settings?tab=google`）の「Google と連携」から連携する。2つの権限の両方にチェックを入れる
6. 連携の前からあるタスクを送るときは、同じタブの「今すぐ同期」を押す

連携が切れたら、同じタブの「再連携」から連携し直す。

## 開発環境の注意

- **テスト：** Windows では、`npm test` をドライブ文字が大文字のパス（`C:\…`）から実行する。小文字の `c:\…`（VS Code のターミナルでなることがある）や、Git Bash の `/c/…` からだと、Vitest がテストの前に失敗する。
- **Prisma Studio：** `npx prisma studio` だけでは起動しない（Prisma 7.10.1 が `.env` の `file:./dev.db` の形に対応していないため）。DB の場所を、`/` 区切りの絶対パスで渡す。Windows では、ドライブ文字を除いて書く形で起動を確かめた。

      npx prisma studio --url "file:///<リポジトリまでのパス>/dev.db"

- **開発サーバー：** 変えたファイルを取り込まず、古いコードのまま動くことがある。そのときは `npm run dev` を起動し直す。
- **DB につなぐ部品：** libsql（`@prisma/adapter-libsql`）を使う。公開版の Turso と同じ部品を、ローカルの SQLite のファイルにも使う（[ADR-029](adr/029-publish-on-vercel.md)）。接続先は `DATABASE_URL` で決まり、ないと「DATABASE_URL がありません」のエラーで止まる。`DATABASE_AUTH_TOKEN` は Turso の鍵で、ローカルのファイルでは要らない。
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

## 公開版の DB

公開版の DB は Turso に置く（[ADR-029](adr/029-publish-on-vercel.md)）。表は、`prisma/migrations/` の SQL を `npm run migrate-cloud` で流して作る。`npx prisma migrate deploy` は `libsql://` の URL を受け付けないので、使えない。

1. リポジトリの直下に `.env.turso` を作り、次の2つを書く。`.gitignore` で Git に入らない。鍵が入るので、共有しない
   - `DATABASE_URL`：Turso の DB の URL。`libsql://` で始まるもの
   - `DATABASE_AUTH_TOKEN`：Turso の鍵
2. リポジトリの直下で実行する

       npm run migrate-cloud

まだ流していないマイグレーションだけを、古い順に流す。どれを流したかは、公開版の DB の表 `_cloud_migrations` に残る。失敗したら、マイグレーションの名前と理由を出して終了コード 1 で終わる。失敗したマイグレーションは全部なかったことになるので、直してから、もう一度実行すればよい。

スキーマを変えたときは、ローカルで `npx prisma migrate dev` を実行してマイグレーションを作り、そのあとで `npm run migrate-cloud` を実行する。

## 添付の保存先

添付ファイルの置き場所は、環境変数で決まる（`src/lib/attachment-store-config.ts`、[ADR-029](adr/029-publish-on-vercel.md)）。

- `BLOB_STORE_ID` か `BLOB_READ_WRITE_TOKEN` がある：Vercel Blob の非公開のストア。どちらも、Vercel でストアをつなぐと自動で入る
- どちらもなく、Vercel の上で動いている：エラーにする（関数の手元に書いたファイルは消えるため）
- それ以外（自分の PC）：`uploads/`

ローカルの `.env` には、この2つを書かない。`npm run backup` が複製するのは `uploads/` だけなので、Vercel Blob の添付は `npm run backup-cloud` で複製する（「公開版のバックアップ」を参照）。

## 公開版のデプロイ

- `main` に push すると、Vercel が build して公開する。ほかのブランチは公開しない（`vercel.json` の `git.deploymentEnabled`）
- build の前に `prisma generate` を動かす（`src/generated` を Git に入れていないため）。関数は東京（`hnd1`）で動かす
- build のときにも `DATABASE_URL` と `DATABASE_AUTH_TOKEN` が要る（API を読み込むときに、設定があるかを確かめるため。build は DB につながない）
- スキーマを変えたときは、push の前に `npm run migrate-cloud` を流す。Vercel の build では、マイグレーションを流さない

## 公開版のログイン

公開版は、作者の Google アカウント1つだけで開ける（[ADR-029](adr/029-publish-on-vercel.md)）。設定は環境変数で行う。自分の PC では、`AUTH_` の2つを書かなければ、ログインなしで動く。

1. `AUTH_SECRET`（cookie の署名の鍵。32文字以上）を作り、公開版の環境変数に入れる

       node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"

2. Google の OAuth クライアントに、戻り先「公開版のオリジン＋`/api/auth/callback`」を足す。カレンダー連携の戻り先（`GOOGLE_REDIRECT_URI`）も残す
3. `AUTH_GOOGLE_SUB`（許可する Google アカウントの番号）を調べる。空のまま公開版で一度ログインすると、「このアカウントでは使えません」と出て、サーバーのログに `[auth] 許可していないアカウント：sub=…` が残る。その番号を入れる

環境変数を変えたら、デプロイし直す。設定が足りないときは、画面も API も 500 になり、開かない（理由はサーバーのログに出る）。

ログインは30日続く。全部のログインを無効にしたいときは、`AUTH_SECRET` を新しい値に変える。

ログインしていない人は、入口（`src/proxy.ts`）と、API の1つずつ（`src/lib/api-auth.ts` の `withAuth`）の2か所で止める。新しい `route.ts` を作るときは、GET・POST などを `withAuth` で包む。忘れると、テスト（`src/lib/api-auth-coverage.test.ts`）が落ちる。

## バックアップ

DB（`dev.db`）、添付のフォルダ（`uploads/`）、作業メモ（`docs/dev-log/`。あるときだけ）を、別の場所へ複製する（ADR-012）。週1回、手動で行う。複製するのは手元の分だけで、公開版は次の「公開版のバックアップ」で複製する。

1. `.env` に `BACKUP_DIR` を書く。複製先の親フォルダで、リポジトリの外の場所にする（例は `.env.example`）
2. リポジトリの直下で実行する

       npm run backup

DB は SQLite の `VACUUM INTO`（今の中身を、別のファイルに書き出す命令）で複製するので、開発サーバーを動かしたままでよい。複製できるのは、ローカルのファイルの DB だけ。

`<BACKUP_DIR>/<日本時間の YYYYMMDD-HHmm>/` に、`dev.db`・`uploads/`・`dev-log/` が複製される。古いバックアップは消さないので、手で消す。

Google カレンダー連携を使うときは、`dev.db` の複製に連携のリフレッシュトークンが入るので、バックアップ先は共有しない。

戻すときは、開発サーバーを止めてから、複製した `dev.db` と `uploads/` を、リポジトリの直下に戻す。

## 公開版のバックアップ

公開版の DB（Turso）と添付（Vercel Blob）を、PC に複製する（[ADR-029](adr/029-publish-on-vercel.md)）。公開版からは読むだけで、書かない。

1. `.env` に `BACKUP_DIR` を書く（上の「バックアップ」と同じ）
2. リポジトリの直下の `.env.turso` に、次の3つを書く。`.gitignore` で Git に入らない。鍵が入るので、共有しない

       DATABASE_URL=""            # Turso の DB の URL。libsql:// で始まるもの
       DATABASE_AUTH_TOKEN=""     # Turso の鍵
       BLOB_READ_WRITE_TOKEN=""   # Vercel Blob の鍵。添付が0件の間は、なくてもよい

3. リポジトリの直下で実行する

       npm run backup-cloud

`<BACKUP_DIR>/cloud-<日本時間の YYYYMMDD-HHmm>/` に、`cloud.db` と `uploads/` ができる。画面に出るのは、複製先、表ごとの行の数、添付の件数だけ。古いバックアップは消さないので、手で消す。

失敗したときは、理由を出して終了コード 1 で終わる。添付の一部だけが失敗したときは、残りの添付と DB は複製され、失敗した添付の id が出る。

タスクや記録の中身がそのまま入るので、バックアップ先は共有しない。Google カレンダー連携の鍵（リフレッシュトークン）は、複製には入れない。

戻すときの注意：

- 手元で中身を見るだけなら、`cloud.db` のコピーをリポジトリの直下に置き、`DATABASE_URL` を `file:./cloud.db` にして動かす（「別の DB で動かす」と同じ）。添付も見るなら、複製した `uploads/` も置く。もとの `uploads/` は、先に別の場所へ移しておく
- Google カレンダーとは、つながっていない状態になる。公開版として使うものだけを、設定の「Google カレンダー」タブから連携し直す。手元で見るだけのときは、連携しない（古い予定で、カレンダーを書き換えてしまうため）
- 公開版の Turso や Vercel Blob へ書き戻すコマンドは、まだない

週1回、Windows のタスク スケジューラから `scripts/backup-cloud.bat` を起動する（作者の PC では、日曜の20時に登録した）。出力は `logs/backup-cloud.log` に日時つきで追記される。登録の手順：

1. タスク スケジューラで「基本タスクの作成」を選ぶ
2. トリガーは「毎週」にする（曜日と時刻は、PC を使っている時間にする）
3. 操作は「プログラムの開始」にして、`scripts/backup-cloud.bat` を、リポジトリの場所からのフルパスで指定する

## 祝日の取り込み

内閣府「国民の祝日」の CSV を取りに行き、DB の祝日（Holiday）を全件の洗い替えで保存する（[ADR-025](adr/025-holiday-import-batch.md)）。期日が祝日のタスクを、前の営業日から今日の画面に出すために使う（[ADR-026](adr/026-due-on-holiday-shows-from-previous-business-day.md)）。

手で実行するときは、リポジトリの直下で実行する。

    npm run import-holidays         # 手元の DB（.env の DATABASE_URL）
    npm run import-holidays-cloud   # 公開版の DB（.env.turso の DATABASE_URL）

成功すると「手元の DB に、祝日を n 件取り込みました（YYYY-MM-DD〜YYYY-MM-DD）」と出る。公開版のときは「公開版の DB に、…」になる。失敗したときは理由を出して終了コード 1 で終わり、DB は変わらない。

月1回、Windows のタスク スケジューラから `scripts/import-holidays.bat` を起動する。手元の DB に入れたあと、`.env.turso` があれば公開版の DB にも入れる。片方が失敗しても、もう片方は動かし、どちらかが失敗したら終了コード 1 で終わる。出力は `logs/import-holidays.log` に日時つきで追記される。登録の手順：

1. タスク スケジューラで「基本タスクの作成」を選ぶ
2. トリガーは「毎月」にする（日にちと時刻は、PC を使っている時間にする）
3. 操作は「プログラムの開始」にして、`scripts/import-holidays.bat` を、リポジトリの場所からのフルパスで指定する

翌年の祝日は、内閣府が前年の2月に CSV へ載せる（2028 年の分は 2027 年2月）。月1回取り込むので、載った月のうちに DB に入る。
