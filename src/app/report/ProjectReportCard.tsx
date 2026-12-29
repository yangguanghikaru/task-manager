"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { formatDateTimeJa } from "@/lib/date";
import type { ProjectStatusValue } from "@/lib/labels";
import { buildProgressReport, type ReportTask } from "@/lib/progress-report";
import { sendRequest } from "@/lib/request";

// GET /api/report の projects の1件（日時は ISO の文字列）
export type ProjectReport = {
  id: number;
  name: string;
  status: ProjectStatusValue;
  lastReportedAt: string | null;
  since: string;
  tasks: ReportTask[];
};

type Props = {
  project: ProjectReport;
  generatedAt: string; // GET の generatedAt。報告済みにするときの reportedAt に使う
  today: string; // 今日（日本時間）の "YYYY-MM-DD"
  onReported: () => void;
};

// コピーのあとの表示。error のときは赤字にする
type Message = { kind: "success" | "error"; text: string };

// S5 の1つのプロジェクト。報告文のプレビューと「報告文をコピー」
export default function ProjectReportCard({
  project,
  generatedAt,
  today,
  onReported,
}: Props) {
  const [message, setMessage] = useState<Message | null>(null);
  const [submitting, setSubmitting] = useState(false); // コピーと報告済みにするのを送っている間だけ true（表示に使う）
  const submittingRef = useRef(false); // 同じく送っている間だけ true（2回目を止める判定に使う）

  // 報告文は buildProgressReport に任せる（画面で組み立て直さない）
  const report = buildProgressReport(project.tasks);

  async function handleCopy() {
    // 送っている間の2回目は無視する。
    // state（submitting）は、同じ tick の2回目の呼び出しではまだ false のまま（再描画の前なので）で間に合わないので、ref で止める（TaskForm と同じ）
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setMessage(null);

    // 1. クリップボードにコピーする。失敗したら、報告済みにはしない
    try {
      await navigator.clipboard.writeText(report);
    } catch {
      submittingRef.current = false;
      setSubmitting(false);
      setMessage({ kind: "error", text: "コピーできませんでした" });
      return;
    }

    // 2. 報告済みにする。reportedAt は、画面に出している報告文を作った GET の日時
    // 注意：返事の型は、sendRequest に渡すところだけでつける（API の返す項目を変えたら、ここも合わせて直す）
    const result = await sendRequest<{
      lastReportedAt: string;
      reportedCount: number;
    }>("/api/report/mark-reported", {
      method: "POST",
      body: {
        projectId: project.id,
        taskIds: project.tasks.map((t) => t.id),
        reportedAt: generatedAt,
      },
      defaultError: "報告済みにできませんでした",
    });
    submittingRef.current = false;
    setSubmitting(false);

    // 3. 結果を出す。成功したら、一覧を取り直す
    if (!result.ok || result.data === null) {
      setMessage({
        kind: "error",
        text: "コピーはできましたが、報告済みにできませんでした",
      });
      return;
    }
    setMessage({
      kind: "success",
      text: `コピーしました（${result.data.reportedCount} 件を報告済みにしました）`,
    });
    onReported();
  }

  return (
    <section className="rounded border p-4">
      {/* 見出しから S7（プロジェクトの画面）へ移れる */}
      <h2 className="text-lg font-bold">
        <Link
          href={`/projects/${project.id}`}
          className="text-blue-600 underline"
        >
          {project.name}
        </Link>
      </h2>
      <p className="mb-3 text-sm text-gray-500">
        {project.lastReportedAt === null
          ? "まだ報告していません（今日の0時から）"
          : `前回の報告：${formatDateTimeJa(project.lastReportedAt, today)}`}
      </p>

      {project.tasks.length === 0 ? (
        <div className="flex items-center gap-4">
          <p className="text-gray-500">報告することはありません</p>
          {/* S2 の新規登録を、このプロジェクトを選んだ状態で開く */}
          <Link
            href={`/tasks?project=${project.id}&new=1`}
            className="text-blue-600 hover:underline"
          >
            タスクを追加
          </Link>
        </div>
      ) : (
        <>
          {/* 報告文のプレビュー。編集はできない（改行と字下げはそのまま出す。長い URL は途中でも折り返す） */}
          <pre className="mb-3 rounded bg-gray-50 p-3 font-sans text-sm wrap-anywhere whitespace-pre-wrap text-black">
            {report}
          </pre>
          <button
            type="button"
            onClick={handleCopy}
            disabled={submitting}
            className="rounded bg-blue-600 px-4 py-1 text-white disabled:opacity-50"
          >
            {submitting ? "コピー中…" : "報告文をコピー"}
          </button>
        </>
      )}

      {message !== null && (
        <p
          className={`mt-2 text-sm ${message.kind === "error" ? "text-red-500" : "text-green-700"}`}
        >
          {message.text}
        </p>
      )}
    </section>
  );
}
