# ADR-008: サーバー処理は Route Handler（REST API）で書く

- ステータス：採用

> 下書き：「決定」「理由」「検討した選択肢」は要件定義書 v0.2 の10章の表による。「背景」と「影響」は表から補った部分を含むので、内容を確認して直すこと。

## 背景

画面から DB を操作する処理を、どこにどう書くかを決める必要があった。

## 検討した選択肢

- Server Actions（記述は短いが、処理の境界が見えにくい）
- Route Handler（app/api/ 配下の REST API）

## 決定

サーバー処理は Route Handler で書く。

## 理由

画面と処理の境界が明確になる。Salesforce の Apex REST の経験と対応づけて説明できる。

## 影響

- API の一覧（要件定義書の API 設計）を先に決めてから実装する
- 画面側は fetch で API を呼ぶ
- 記述量は Server Actions より増える
