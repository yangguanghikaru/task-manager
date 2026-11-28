# ADR-001: Next.js で開発する

- ステータス：採用

## 背景

Notion でのタスク管理を置き換える、実際に使えるプロダクトを作る。作者は Salesforce の実務経験（Apex、LWC、Flow、API連携など）があるが、Web開発（Next.js、React、TypeScript、データベース、ORM）は未経験である。

## 検討した選択肢

- Salesforce Developer Edition で作る
- Next.js（App Router）+ TypeScript で作る

## 決定

Next.js（App Router）+ TypeScript で開発する。

## 理由

Salesforce 以外の開発経験を積み、志望の幅を広げるため。

## 影響

- Web 固有の概念（ORM、マイグレーション、React の描画など）を新たに学ぶ必要がある
- M1 は理解のために自分でコードを書く
- Salesforce で培ったオブジェクト設計・権限設計の考え方は、データ設計に活かせる
