import "dotenv/config";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient, type Prisma } from "../src/generated/prisma/client";
import { addDays, getTodayInTokyo } from "../src/lib/date";
import { DB_BUSY_TIMEOUT_MS, resolveDbConfig } from "../src/lib/db-config";
import { keywordsToText } from "../src/lib/master-validation";

const adapter = new PrismaLibSql({
  ...resolveDbConfig(process.env),
  timeout: DB_BUSY_TIMEOUT_MS,
});
const prisma = new PrismaClient({ adapter });

async function main() {
  const me = await prisma.person.upsert({
    where: { name: "陽光" },
    update: { isMe: true },
    create: { name: "陽光", isMe: true },
  });

  const sample1 = await prisma.person.upsert({
    where: { name: "サンプル1" },
    update: {},
    create: { name: "サンプル1" },
  });

  const sample2 = await prisma.person.upsert({
    where: { name: "サンプル2" },
    update: {},
    create: { name: "サンプル2" },
  });

  const sample3 = await prisma.person.upsert({
    where: { name: "サンプル3" },
    update: {},
    create: { name: "サンプル3" },
  });

  const project1 = await prisma.project.upsert({
    where: { name: "プロジェクト1" },
    update: { plName: "サンプル1" },
    create: { name: "プロジェクト1", plName: "サンプル1" },
  });

  const project2 = await prisma.project.upsert({
    where: { name: "プロジェクト2" },
    update: { phase: "ENHANCEMENT", plName: "サンプル2" },
    create: {
      name: "プロジェクト2",
      phase: "ENHANCEMENT",
      plName: "サンプル2",
    },
  });

  const project3 = await prisma.project.upsert({
    where: { name: "プロジェクト3" },
    update: { phase: "MAINTENANCE", status: "FINISHED" },
    create: { name: "プロジェクト3", phase: "MAINTENANCE", status: "FINISHED" },
  });

  // --- 技術タグ（F11、ADR-024） ---
  // update は空にする（作者が S6 で直したキーワードを、seed で上書きしない）。
  // キーワードは、API と同じく改行でつないで入れる。タグの名前はキーワードに入れなくてよい
  const tags: { name: string; keywords: string[] }[] = [
    {
      name: "権限",
      keywords: [
        "プロファイル",
        "権限セット",
        "共有ルール",
        "ロール",
        "項目レベルセキュリティ",
        "公開グループ",
      ],
    },
    {
      name: "フロー",
      keywords: ["Flow", "プロセスビルダー", "ワークフロー", "承認プロセス"],
    },
    {
      name: "レポート・ダッシュボード",
      keywords: ["レポート", "ダッシュボード", "レポートタイプ"],
    },
    { name: "Apex", keywords: ["トリガ", "バッチ", "テストクラス", "SOQL"] },
    {
      name: "外部連携",
      keywords: ["API", "連携", "REST", "SOAP", "指定ログイン情報"],
    },
    { name: "Visualforce", keywords: ["VF"] },
    {
      name: "レコードページ",
      keywords: [
        "ページレイアウト",
        "Lightning アプリケーションビルダー",
        "動的フォーム",
      ],
    },
    { name: "Tableau", keywords: [] },
  ];
  // 登録順（id の順）が、この配列の順になるように、1件ずつ入れる
  for (const tag of tags) {
    await prisma.tag.upsert({
      where: { name: tag.name },
      update: {},
      create: { name: tag.name, keywords: keywordsToText(tag.keywords) },
    });
  }

  // --- サンプルのタスク ---
  // 開発用 DB のタスクを消したり増やしたりしないよう、1件もないときだけ入れる
  if ((await prisma.task.count()) > 0) {
    console.log("タスクがすでにあるので、サンプルのタスクは入れませんでした");
    return;
  }

  // 日付は、seed を実行した日から数える
  const now = new Date();
  const today = getTodayInTokyo(now);
  const completedAt = new Date(now.getTime() - 24 * 60 * 60 * 1000); // 1日前

  // API を通さないので、POST /api/tasks の入力チェックと同じ規則を、ここで守る
  // - 担当者が自分：確認日を入れない
  // - 担当者が他人：期日か確認日を必ず入れる
  const tasks: Prisma.TaskCreateManyInput[] = [
    // 期限切れ
    {
      title: "商談の入力規則を追加する",
      projectId: project1.id,
      assigneeId: me.id,
      status: "IN_PROGRESS",
      kind: "NEW",
      dueDate: addDays(today, -3),
    },
    // 今日・振られたタスク
    {
      title: "取引先レポートの集計条件を直す",
      projectId: project1.id,
      assigneeId: me.id,
      requesterId: sample1.id,
      status: "NOT_STARTED",
      kind: "FIX",
      dueDate: today,
    },
    // 今週。日曜日に実行すると、明日は来週なので「今週」は空になる（仕様どおり）
    {
      title: "承認プロセスの通知が届かない原因を調べる",
      projectId: project2.id,
      assigneeId: me.id,
      status: "PENDING_CONFIRMATION",
      kind: "RESEARCH",
      dueDate: addDays(today, 1),
    },
    // 期日なし
    {
      title: "ダッシュボードの構成案を作る",
      projectId: project2.id,
      assigneeId: me.id,
      status: "NOT_STARTED",
      kind: "NEW",
    },
    // 依頼の確認（確認日が今日）
    {
      title: "権限セットの一覧を作る",
      projectId: project1.id,
      assigneeId: sample2.id,
      status: "NOT_STARTED",
      kind: "NEW",
      dueDate: addDays(today, 5),
      followUpDate: today,
    },
    // 依頼（確認はまだ先）
    {
      title: "データ移行用の CSV を準備する",
      projectId: project2.id,
      assigneeId: sample3.id,
      status: "IN_PROGRESS",
      kind: "NEW",
      dueDate: addDays(today, 14),
    },
    // 期限切れの依頼
    {
      title: "ページレイアウトの項目の順番を直す",
      projectId: project1.id,
      assigneeId: sample1.id,
      status: "NOT_STARTED",
      kind: "FIX",
      dueDate: addDays(today, -2),
    },
    // 振られたタスク
    {
      title: "Apex バッチの処理時間を調べる",
      projectId: project2.id,
      assigneeId: me.id,
      requesterId: sample2.id,
      status: "IN_PROGRESS",
      kind: "RESEARCH",
      dueDate: addDays(today, 10),
    },
    // 完了（報告前）
    {
      title: "フローのエラーメッセージを直す",
      projectId: project1.id,
      assigneeId: me.id,
      requesterId: sample1.id,
      status: "FINISHED",
      kind: "FIX",
      dueDate: addDays(today, -1),
      completedAt,
    },
    // 終了したプロジェクトの完了（終了したプロジェクトには、完了のタスクだけを入れる）
    {
      title: "カスタムオブジェクトを作成する",
      projectId: project3.id,
      assigneeId: me.id,
      status: "FINISHED",
      kind: "NEW",
      dueDate: addDays(today, -20),
      completedAt,
    },
  ];
  await prisma.task.createMany({ data: tasks });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
