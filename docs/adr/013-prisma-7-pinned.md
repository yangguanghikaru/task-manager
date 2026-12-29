# ADR-013: Prisma は 7 系に固定する

- ステータス：採用
- 日付：2026-11-28

## 背景

ORM に Prisma を使うことは ADR-007 で決定済み。M0 でセットアップを始めたところ、Prisma 8 の CLI が導入され、Prisma 7 向けの初期化コマンドが使えなかった。調査の結果、Prisma 8 の SQLite 対応は Early Access（リリース候補段階）であり、公式の初期化コマンドが SQLite の構成を自動で作らず、手作業での組み立てが必要だった。

## 検討した選択肢

- Prisma 8 を使う：最新だが、SQLite が Early Access
- Prisma 7 系に固定する
- ORM を使わず SQL を直接書く：ORM の採用は ADR-007 で決定済みのため対象外

## 決定

Prisma 7 系（prisma@7、@prisma/client@7、@prisma/adapter-better-sqlite3@7。2026-12-27 から `@prisma/adapter-libsql@7`（ADR-029））に固定する。

## 理由

- 学習用の個人開発では、情報が豊富で安定した版を使うほうが、設計の学習に集中できる
- Prisma 8 の SQLite 対応は正式版（GA）ではない
- エラーが出たときに、自分のミスか製品側の不安定さかを区別しにくくなる

## 影響

- メリット：公式ドキュメント・解説記事が豊富で、エラーを調べやすい
- デメリット：最新版ではなく、将来 8 への移行作業が必要になる可能性がある
- 既知の警告：npm audit で、effect（prisma → @prisma/config 経由）に ReDoS の警告が 3 件出る。これは開発用の依存（devDependencies）の中だけに存在し、アプリ本体の実行には含まれない。ローカル専用・1名利用のため、リスクを許容する。npm audit fix --force は Prisma 6 に戻るため使用しない
- 見直す条件：Prisma 8 の SQLite 対応が正式版（GA）になったとき、または 7 系の更新で警告が解消されたとき（M7 で npm update を実行して確認する）

## 追記（2026-12-29）

Vercel に公開したので（[ADR-029](029-publish-on-vercel.md)）、「既知の警告」の「ローカル専用・1名利用のため」という理由は当てはまらなくなった。確かめ直し、次の理由で、引き続きリスクを許容する。

- npm audit の high は、prisma・@prisma/config・effect・mysql2 の4つ。effect と mysql2 は、Prisma の CLI（prisma）の依存として入っている
- next build が出した、サーバーで使うファイルの一覧（.next の *.nft.json）に、この4つは入っていなかった。アプリは libsql で DB につなぎ、MySQL は使わない
- 公開版は、ログインを二重にして、作者だけが使う
- npm audit fix --force は、引き続き使わない
