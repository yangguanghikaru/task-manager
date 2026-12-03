# ADR-017: cacheComponents と partialPrefetching を有効のまま使う

- ステータス：採用
- 日付：2026-12-01

## 背景

`next.config.ts` の `cacheComponents: true` と `partialPrefetching: true` は、create-next-app が作った最初のコミット（829025f、2026-11-28）から入っていた。どちらも、有効にした理由の記録がなかった。2026-12-01 に、2つの設定の意味と、このアプリへの影響を調査した（`docs/dev-log/2026-12-01.md` の「調査：next.config.ts の cacheComponents と partialPrefetching」の節）。

## 検討した選択肢

- 案A：両方とも有効のまま使う
- 案B：両方とも外す
- 案C：partialPrefetching だけを外す（cacheComponents は残す）

## 決定

案A とする。`cacheComponents` と `partialPrefetching` を、両方とも有効のまま使う。

## 理由

- どちらも experimental（実験的な機能）ではない。cacheComponents は 16.0.0 で `experimental.cacheComponents` から最上位の設定に移って安定版になり、partialPrefetching は 16.3.0 で最上位の設定として追加された（`node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/cacheComponents.md`、`node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/partialPrefetching.md`）
- 次のメジャーリリースで、2つとも常に有効になり、設定項目はなくなる（同じ2つのファイル）
- 今の画面と API の動きは、2026-11-29 の build で確かめたとおりで、問題がない（`/` と `/tasks` は事前描画、`/api/people`・`/api/tasks`・`/api/projects` はリクエストごとに実行）
- 案B は、次のメジャーリリースで設定がなくなったときに、もう一度対応し直すことになる。また、今の動きに問題がないので、外す理由がない
- 案C は、cacheComponents が有効なまま partialPrefetching を設定しないと、警告が出る。`false` にするのは、partialPrefetching より前に Cache Components を使い始めたアプリを移行する間だけ、とされている（partialPrefetching.md・cacheComponents.md）。このアプリは、これにあたらない

## 影響

- 守ること：request を使わない GET の Route Handler は、build 時に事前描画され、結果が固定される。リクエストのたびに実行したい GET には、先頭で `await connection()`（`next/server`）を書く（例：`/api/people`。`connection()` がないと build 時に事前描画され、あるとリクエストごとに実行されることを、2026-11-29 の build で確かめた。`docs/dev-log/2026-12-01.md` の「このアプリへの影響」の表。仕組みの出典：`node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md` の「With Cache Components」の節、`node_modules/next/dist/docs/01-app/03-api-reference/04-functions/connection.md`）
- 守ること：画面の移動（`<Link>`）では、前の画面は外されずに React の `<Activity>` で隠される。状態は残り、effect は隠したときに片づけられ、再び表示したときに作り直される（cacheComponents.md の「Navigation with Activity」）。たとえば、ヘッダーで S1 に戻ると、前の表示が残ったまま、`useEffect` の fetch がもう一度実行される（2026-12-01 にブラウザで確認。`/api/tasks` へのリクエストが再び出て、「読み込み中…」の表示は出なかった）
- 未確認：2026-11-29 に開発中の S1 で起きた画面の点滅（ページ全体の再読み込みの繰り返し）と、この2つの設定の関係。関係があるという証拠も、ないという証拠もない（`docs/dev-log/2026-11-29.md` の点滅の調査）
