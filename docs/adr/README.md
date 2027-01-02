# ADR（設計判断の記録）

設計上の判断と、その理由を1件ずつ残す。各 ADR は「背景／検討した選択肢／決定／理由／影響」の5項目で書く。

本文に出てくる `docs/dev-log/…` は、作者の手元の作業メモを指す。2026-12-25 から、リポジトリには含めない。

| No.                                                           | 決定                                                                                                   | ステータス                                                |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| [001](001-nextjs.md)                                          | Next.js で開発する                                                                                     | 採用                                                      |
| [002](002-merge-customer-project.md)                          | 顧客とプロジェクトを統合し、フェーズを項目で持つ                                                       | 採用                                                      |
| [003](003-markdown-and-attachments.md)                        | 記録は Markdown に統一し、添付は PDF と画像のみとする                                                  | 採用                                                      |
| [004](004-local-only.md)                                      | ローカル専用とし、Slack 連携とスマホ対応は行わない                                                     | 一部を置き換え（ADR-029）。Slack 連携を行わないことは有効 |
| [005](005-personal-dev-environment.md)                        | 個人 PC・個人アカウント・サンプルデータで開発する                                                      | 採用                                                      |
| [006](006-completion-report-by-requester.md)                  | 週報ではなく、依頼者別の完了報告を出力する                                                             | 置き換え（ADR-023）                                       |
| [007](007-prisma-orm.md)                                      | ORM に Prisma を使う                                                                                   | 採用                                                      |
| [008](008-route-handler.md)                                   | サーバー処理は Route Handler（REST API）で書く                                                         | 採用                                                      |
| [009](009-like-search.md)                                     | 検索は MVP では部分一致（LIKE）とする                                                                  | 採用                                                      |
| [010](010-person-master.md)                                   | 担当者・依頼者は人のマスタから選ぶ                                                                     | 採用                                                      |
| [011](011-derive-delegated-status.md)                         | 「依頼中」はステータスに持たず、担当者が自分以外かで判定する                                           | 採用                                                      |
| [012](012-local-attachment-storage.md)                        | 添付はローカルのフォルダに保存し、DB にはパスのみ持つ                                                  | 採用（公開版の保存先と、上限は ADR-029 で変更）           |
| [013](013-prisma-7-pinned.md)                                 | Prisma は 7 系に固定する                                                                               | 採用                                                      |
| [014](014-defer-priority-field.md)                            | 優先度の項目を MVP から外す                                                                            | 採用                                                      |
| [015](015-date-as-string.md)                                  | 日付だけの項目は "YYYY-MM-DD" の文字列で持つ                                                           | 採用                                                      |
| [016](016-auto-follow-up-date.md)                             | 確認日が空なら、期日の7日前を表示のたびに計算する                                                      | 採用                                                      |
| [017](017-keep-cache-components.md)                           | cacheComponents と partialPrefetching を有効のまま使う                                                 | 採用                                                      |
| [018](018-filter-on-client.md)                                | S2 の絞り込みは画面の側の関数で行い、完了を含めるかだけを API で分ける                                 | 採用                                                      |
| [019](019-url-as-single-source.md)                            | S2 の画面の状態は URL だけに持ち、useState に写さない                                                  | 採用                                                      |
| [020](020-keep-fix-of-on-kind-change.md)                      | 種類を修正以外に変えても、修正元タスクを残す                                                           | 採用                                                      |
| [021](021-no-unfinished-task-in-finished-project.md)          | 終了したプロジェクトには、完了以外のタスクを置かない                                                   | 採用                                                      |
| [022](022-attachment-type-by-magic-bytes.md)                  | 添付の種類は先頭のバイトで判定し、まとめて添付するときは全部を確かめてから保存する                     | 採用（まとめて添付するときの扱いと上限は ADR-029 で変更） |
| [023](023-progress-report-by-project.md)                      | 報告は、依頼者別の完了報告ではなく、プロジェクトごとの進捗報告にする                                   | 採用                                                      |
| [024](024-tag-suggestion-by-keywords.md)                      | 技術タグの候補は、タグごとのキーワードの一致で出し、押したときだけ付ける                               | 採用                                                      |
| [025](025-holiday-import-batch.md)                            | 祝日は内閣府の CSV を定期バッチで取り込み、DB に全件の洗い替えで保存する                               | 採用（公開版の DB にも入れる。ADR-029）                   |
| [026](026-due-on-holiday-shows-from-previous-business-day.md) | 期日が休みの日なら、前の営業日から元の期日までは「今日」に出し、元の期日を過ぎたら「期限切れ」にする   | 採用                                                      |
| [027](027-project-category.md)                                | 会社以外のタスクは、プロジェクトに区分（業務／個人）を足して扱う                                       | 採用                                                      |
| [028](028-google-calendar-sync.md)                            | 個人のタスクを Google カレンダーの専用カレンダーへ書き込み、メインのカレンダーの予定を今日の画面で読む | 採用（同期の重なりの防ぎ方は ADR-029 で変更）             |
| [029](029-publish-on-vercel.md)                               | 個人のタスク用に Vercel へ公開し、二重のログインで自分だけが使えるようにする                           | 採用                                                      |
| [030](030-mmd-in-browser-only.md)                             | MMD のモデルとダンスは端末のブラウザーにだけ保存し、今日の画面の背景に表示する                         | 採用                                                      |
