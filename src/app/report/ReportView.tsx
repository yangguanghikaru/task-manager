"use client";

import { useEffect, useState } from "react";
import { getTodayInTokyo } from "@/lib/date";
import ProjectReportCard, { type ProjectReport } from "./ProjectReportCard";

type LoadResult =
  | {
      ok: true;
      generatedAt: string;
      projects: ProjectReport[];
      today: string;
    }
  | { ok: false; error: string };

// API からデータを取得する（S6 の loadMasters と同じ形）。
// 注意：res.json() の結果に型をつけるのは、この関数の中だけにする。
// ここは型のチェックが効かない境目なので、API の返す項目を変えたら、ここの型も合わせて直す
async function loadReport(): Promise<LoadResult> {
  try {
    const res = await fetch("/api/report");
    if (!res.ok) {
      return { ok: false, error: "データの取得に失敗しました" };
    }
    const data: { generatedAt: string; projects: ProjectReport[] } =
      await res.json();
    // 「前回の報告」の日付で、今年なら年を省くために、今日（日本時間）の日付も持つ
    const today = getTodayInTokyo(new Date());
    return { ok: true, ...data, today };
  } catch {
    // サーバーにつながらないときなど。返事が JSON でないときも、ここに来る（LatestRecord と同じ）
    return { ok: false, error: "データの取得に失敗しました" };
  }
}

export default function ReportView() {
  const [result, setResult] = useState<LoadResult | null>(null);

  useEffect(() => {
    loadReport().then(setResult);
  }, []);

  if (result === null) {
    return <p className="p-8">読み込み中…</p>;
  }
  if (!result.ok) {
    return <p className="p-8 text-red-500">{result.error}</p>;
  }

  // 報告済みにしたあとに、取り直す。返事が来るまで result を変えないので、今の表示は出たままになる
  // （カードも作り直されないので、カードの「コピーしました」の表示が残る）
  function reload() {
    loadReport().then(setResult);
  }

  return (
    <main className="p-8">
      <h1 className="mb-4 text-2xl font-bold">進捗報告</h1>
      {result.projects.length === 0 ? (
        <p className="text-gray-500">進行中のプロジェクトがありません</p>
      ) : (
        <div className="flex flex-col gap-6">
          {result.projects.map((project) => (
            <ProjectReportCard
              key={project.id}
              project={project}
              generatedAt={result.generatedAt}
              today={result.today}
              onReported={reload}
            />
          ))}
        </div>
      )}
    </main>
  );
}
