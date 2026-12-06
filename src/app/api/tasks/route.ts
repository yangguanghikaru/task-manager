import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { TaskKind } from "@/generated/prisma/client";
import { isValidDateString, MIN_YEAR } from "@/lib/date";
import {
  checkFixOf,
  isFollowUpDateAllowed,
  isValidDelegatedTaskDates,
  parseFixOfId,
  parseIncludeFinished,
} from "@/lib/task-validation";

// 任意の日付項目：未指定なら null、不正なら undefined（エラー）を返す
function parseOptionalDate(value: unknown): string | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string" || !isValidDateString(value)) return undefined;
  return value;
}

import { TaskStatus } from "@/generated/prisma/client";
// （TaskKind と一緒に、1行にまとめて書いても構いません）

export async function GET(request: Request) {
  // リクエストのたびに実行する（build 時に結果を作って保存させない）。
  // この GET は request の URL を読むので、これがなくても今は事前描画（prerender）されないが、
  // その処理に頼らずに保証するため、明示する（ADR-017）
  await connection();

  const includeFinished = parseIncludeFinished(
    new URL(request.url).searchParams.get("includeFinished"),
  );
  if (includeFinished === null) {
    return Response.json(
      { error: "includeFinished は true か false で指定してください" },
      { status: 400 },
    );
  }

  const tasks = await prisma.task.findMany({
    where: includeFinished ? {} : { status: { not: TaskStatus.FINISHED } },
    orderBy: [
      { dueDate: { sort: "asc", nulls: "last" } },
      { createdAt: "desc" },
    ],
    include: { project: true, assignee: true, requester: true },
  });

  return Response.json(tasks);
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "JSON の形式が不正です" }, { status: 400 });
  }
  const data = body as Record<string, unknown>;

  // --- title のチェック ---
  const title = typeof data.title === "string" ? data.title.trim() : "";
  if (title === "") {
    return Response.json({ error: "title は必須です" }, { status: 400 });
  }

  // --- projectId のチェック ---
  const projectId = data.projectId;
  if (typeof projectId !== "number" || !Number.isInteger(projectId)) {
    return Response.json(
      { error: "projectId は整数で指定してください" },
      { status: 400 },
    );
  }
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (project === null) {
    return Response.json(
      { error: "指定されたプロジェクトが存在しません" },
      { status: 400 },
    );
  }

  // --- 担当者 ---
  // 指定なし（null のまま）のときは、あとで自分（isMe の人）を入れる
  let specifiedAssigneeId: number | null = null;

  if (data.assigneeId !== undefined) {
    // 指定あり：整数か確認 → 存在するか確認
    const raw = data.assigneeId;
    if (typeof raw !== "number" || !Number.isInteger(raw)) {
      return Response.json(
        { error: "assigneeId は整数で指定してください" },
        { status: 400 },
      );
    }
    const assignee = await prisma.person.findUnique({ where: { id: raw } });
    if (assignee === null) {
      return Response.json(
        { error: "指定された担当者が存在しません" },
        { status: 400 },
      );
    }
    specifiedAssigneeId = assignee.id;
  }

  // --- 依頼者（任意） ---
  let requesterId: number | null = null;

  if (data.requesterId !== undefined && data.requesterId !== null) {
    // 整数か確認 → その人が存在するか確認 → requesterId に入れる
    const raw = data.requesterId;
    if (typeof raw !== "number" || !Number.isInteger(raw)) {
      return Response.json(
        { error: "requesterId は整数で指定してください" },
        { status: 400 },
      );
    }
    const requester = await prisma.person.findUnique({ where: { id: raw } });
    if (requester === null) {
      return Response.json(
        { error: "指定された依頼者が存在しません" },
        { status: 400 },
      );
    }
    requesterId = requester.id;
  }

  // --- 種類 ---
  let kind: TaskKind = TaskKind.NEW;

  if (data.kind !== undefined) {
    const raw = data.kind;
    if (
      typeof raw !== "string" ||
      !Object.values(TaskKind).includes(raw as TaskKind)
    ) {
      return Response.json(
        { error: "kind は NEW / FIX / RESEARCH のどれかで指定してください" },
        { status: 400 },
      );
    }
    kind = raw as TaskKind;
  }

  // --- 修正元タスク（任意） ---
  const fixOfId = parseFixOfId(data.fixOfId);
  if (fixOfId === undefined) {
    return Response.json(
      { error: "fixOfId は正の整数で指定してください" },
      { status: 400 },
    );
  }
  if (fixOfId !== null) {
    // 指定あり：種類 → 存在 → プロジェクトの順に調べる（完了したタスクも指定できる）
    const fixOf = await prisma.task.findUnique({
      where: { id: fixOfId },
      select: { projectId: true },
    });
    const fixOfError = checkFixOf({
      kind,
      projectId,
      fixOfProjectId: fixOf?.projectId ?? null,
    });
    if (fixOfError !== null) {
      return Response.json({ error: fixOfError }, { status: 400 });
    }
  }

  // --- 日付 ---
  const requestedDate = parseOptionalDate(data.requestedDate);
  const dueDate = parseOptionalDate(data.dueDate);
  const followUpDate = parseOptionalDate(data.followUpDate);

  if (
    requestedDate === undefined ||
    dueDate === undefined ||
    followUpDate === undefined
  ) {
    return Response.json(
      {
        error: `日付は YYYY-MM-DD の形式で、${MIN_YEAR}年以降の実在する日付を指定してください`,
      },
      { status: 400 },
    );
  }

  // --- 依頼元URL（任意） ---
  let sourceUrl: string | null = null;

  if (data.sourceUrl !== undefined && data.sourceUrl !== null) {
    const raw = data.sourceUrl;
    if (typeof raw !== "string") {
      return Response.json(
        { error: "sourceUrl は文字列で指定してください" },
        { status: 400 },
      );
    }
    const trimmed = raw.trim();
    sourceUrl = trimmed === "" ? null : trimmed;
  }

  // --- 自分（isMe の人）の取得 ---
  // 項目ごとのチェックが終わってから、1回だけ取得する。
  // 担当者の初期値と、確認日・他人に振ったタスクの判定で使う
  const me = await prisma.person.findFirst({ where: { isMe: true } });
  if (me === null) {
    return Response.json(
      { error: "自分（isMe）の人が登録されていません" },
      { status: 500 },
    );
  }
  const assigneeId = specifiedAssigneeId ?? me.id;

  // --- 自分のタスクの確認日 ---
  if (!isFollowUpDateAllowed({ assigneeId, meId: me.id, followUpDate })) {
    return Response.json(
      { error: "担当者が自分のタスクには、確認日を入力できません" },
      { status: 400 },
    );
  }

  // --- 他人に振ったタスクの日付 ---
  if (
    !isValidDelegatedTaskDates({
      assigneeId,
      meId: me.id,
      dueDate,
      followUpDate,
    })
  ) {
    return Response.json(
      {
        error:
          "担当者が自分以外のときは、確認日か期日のどちらかを入力してください",
      },
      { status: 400 },
    );
  }

  // --- 作成 ---
  const task = await prisma.task.create({
    data: {
      title,
      projectId,
      assigneeId,
      requesterId,
      kind,
      fixOfId,
      requestedDate,
      dueDate,
      followUpDate,
      sourceUrl,
    },
    include: { project: true, assignee: true, requester: true },
  });

  return Response.json(task, { status: 201 });
}
