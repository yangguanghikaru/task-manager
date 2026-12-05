"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  PROJECT_PHASE_LABELS,
  PROJECT_STATUS_LABELS,
  type ProjectStatusValue,
} from "@/lib/labels";
import type { ProjectPhaseValue } from "@/lib/master-validation";
import PersonForm from "./PersonForm";
import ProjectForm from "./ProjectForm";
import ProjectStatusButton from "./ProjectStatusButton";

type ProjectRow = {
  id: number;
  name: string;
  phase: ProjectPhaseValue;
  plName: string | null;
  status: ProjectStatusValue;
};

type PersonRow = { id: number; name: string; isMe: boolean };

type LoadResult =
  | { ok: true; projects: ProjectRow[]; people: PersonRow[] }
  | { ok: false; error: string };

// API からデータを取得する（S2 の loadTasks と同じ形）。終了したプロジェクトも含める。
// 注意：res.json() の結果に型をつけるのは、この関数の中だけにする。
// ここは型のチェックが効かない境目なので、API の返す項目を変えたら、ここの型も合わせて直す
async function loadMasters(): Promise<LoadResult> {
  const [projectsRes, peopleRes] = await Promise.all([
    fetch("/api/projects"),
    fetch("/api/people"),
  ]);
  if (!projectsRes.ok || !peopleRes.ok) {
    return { ok: false, error: "データの取得に失敗しました" };
  }
  const projects: ProjectRow[] = await projectsRes.json();
  const people: PersonRow[] = await peopleRes.json();
  return { ok: true, projects, people };
}

export default function SettingsView() {
  const searchParams = useSearchParams();
  const [result, setResult] = useState<LoadResult | null>(null);

  useEffect(() => {
    loadMasters().then(setResult);
  }, []);

  if (result === null) {
    return <p className="p-8">読み込み中…</p>;
  }
  if (!result.ok) {
    return <p className="p-8 text-red-500">{result.error}</p>;
  }

  // 追加やステータスの変更のあとに、一覧を取り直す。返事が来るまで result を変えないので、今の一覧は出たままになる
  function reload() {
    loadMasters().then(setResult);
  }

  // どのタブかは useState に写さず、描画のたびに URL から求める（ADR-019）。
  // people 以外の値は、エラーにせず「プロジェクト」にする
  const isPeople = searchParams.get("tab") === "people";

  return (
    <main className="p-8">
      <h1 className="mb-4 text-2xl font-bold">設定</h1>

      <nav aria-label="設定の種類" className="mb-4 flex gap-6">
        <TabLink href="/settings" label="プロジェクト" selected={!isPeople} />
        <TabLink href="/settings?tab=people" label="人" selected={isPeople} />
      </nav>

      {isPeople ? (
        <>
          <PersonTable people={result.people} />
          <PersonForm onAdded={reload} />
        </>
      ) : (
        <>
          <ProjectTable projects={result.projects} onUpdated={reload} />
          <ProjectForm onAdded={reload} />
        </>
      )}
    </main>
  );
}

function TabLink({
  href,
  label,
  selected,
}: {
  href: string;
  label: string;
  selected: boolean;
}) {
  return (
    <Link
      href={href}
      className={selected ? "font-bold underline" : "hover:underline"}
      aria-current={selected ? "page" : undefined}
    >
      {label}
    </Link>
  );
}

function ProjectTable({
  projects,
  onUpdated,
}: {
  projects: ProjectRow[];
  onUpdated: () => void;
}) {
  return (
    <table className="w-full text-left">
      <thead>
        <tr className="border-b">
          <th className="py-2">名前</th>
          <th className="py-2">フェーズ</th>
          <th className="py-2">PL 名</th>
          <th className="py-2">ステータス</th>
          <th className="py-2">操作</th>
        </tr>
      </thead>
      <tbody>
        {projects.map((p) => (
          <tr key={p.id} className="border-b">
            <td className="py-2">{p.name}</td>
            <td className="py-2">{PROJECT_PHASE_LABELS[p.phase]}</td>
            <td className="py-2">{p.plName ?? "—"}</td>
            <td className="py-2">{PROJECT_STATUS_LABELS[p.status]}</td>
            <td className="py-2">
              <ProjectStatusButton
                id={p.id}
                status={p.status}
                onUpdated={onUpdated}
              />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function PersonTable({ people }: { people: PersonRow[] }) {
  return (
    <table className="w-full text-left">
      <thead>
        <tr className="border-b">
          <th className="py-2">名前</th>
          <th className="py-2">自分</th>
        </tr>
      </thead>
      <tbody>
        {people.map((p) => (
          <tr key={p.id} className="border-b">
            <td className="py-2">{p.name}</td>
            <td className="py-2">{p.isMe && "✓"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
