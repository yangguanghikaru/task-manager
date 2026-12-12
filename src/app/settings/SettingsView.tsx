"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  PROJECT_PHASE_LABELS,
  PROJECT_STATUS_LABELS,
  type ProjectStatusValue,
} from "@/lib/labels";
import ReloadError, { RELOAD_ERROR } from "@/components/ReloadError";
import type { ProjectPhaseValue } from "@/lib/master-validation";
import PersonForm from "./PersonForm";
import ProjectForm from "./ProjectForm";
import ProjectStatusButton from "./ProjectStatusButton";
import TagForm from "./TagForm";
import TagRow, { type TagRowData } from "./TagRow";

type ProjectRow = {
  id: number;
  name: string;
  phase: ProjectPhaseValue;
  plName: string | null;
  status: ProjectStatusValue;
};

type PersonRow = { id: number; name: string; isMe: boolean };

type LoadResult =
  | {
      ok: true;
      projects: ProjectRow[];
      people: PersonRow[];
      tags: TagRowData[];
    }
  | { ok: false; error: string };

// API からデータを取得する（S2 の loadTasks と同じ形）。終了したプロジェクトも含める。
// 注意：res.json() の結果に型をつけるのは、この関数の中だけにする。
// ここは型のチェックが効かない境目なので、API の返す項目を変えたら、ここの型も合わせて直す
async function loadMasters(): Promise<LoadResult> {
  try {
    const [projectsRes, peopleRes, tagsRes] = await Promise.all([
      fetch("/api/projects"),
      fetch("/api/people"),
      fetch("/api/tags"),
    ]);
    if (!projectsRes.ok || !peopleRes.ok || !tagsRes.ok) {
      return { ok: false, error: "データの取得に失敗しました" };
    }
    const projects: ProjectRow[] = await projectsRes.json();
    const people: PersonRow[] = await peopleRes.json();
    const tags: TagRowData[] = await tagsRes.json();
    return { ok: true, projects, people, tags };
  } catch {
    // サーバーにつながらないときなど。返事が JSON でないときも、ここに来る（LatestRecord と同じ）
    return { ok: false, error: "データの取得に失敗しました" };
  }
}

export default function SettingsView() {
  const searchParams = useSearchParams();
  const [result, setResult] = useState<LoadResult | null>(null);
  // 取り直しに失敗したときの文。失敗していなければ null
  const [reloadError, setReloadError] = useState<string | null>(null);

  useEffect(() => {
    loadMasters().then(setResult);
  }, []);

  if (result === null) {
    return <p className="p-8">読み込み中…</p>;
  }
  if (!result.ok) {
    return <p className="p-8 text-red-500">{result.error}</p>;
  }

  // 追加やステータスの変更のあとに、一覧を取り直す。返事が来るまで result を変えないので、今の一覧は出たままになる。
  // 失敗したら、今の一覧を残したまま、画面の上に赤字を出す。次に成功したら赤字を消す
  function reload() {
    loadMasters().then((loaded) => {
      if (loaded.ok) {
        setResult(loaded);
        setReloadError(null);
      } else {
        setReloadError(RELOAD_ERROR);
      }
    });
  }

  // どのタブかは useState に写さず、描画のたびに URL から求める（ADR-019）。
  // people・tags 以外の値は、エラーにせず「プロジェクト」にする
  const tab = searchParams.get("tab");
  const isPeople = tab === "people";
  const isTags = tab === "tags";

  return (
    <main className="p-8">
      <h1 className="mb-4 text-2xl font-bold">設定</h1>
      <ReloadError message={reloadError} />

      <nav aria-label="設定の種類" className="mb-4 flex gap-6">
        <TabLink
          href="/settings"
          label="プロジェクト"
          selected={!isPeople && !isTags}
        />
        <TabLink href="/settings?tab=people" label="人" selected={isPeople} />
        <TabLink href="/settings?tab=tags" label="技術タグ" selected={isTags} />
      </nav>

      {isTags ? (
        <>
          <TagTable tags={result.tags} onUpdated={reload} />
          <TagForm onAdded={reload} />
        </>
      ) : isPeople ? (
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
            <td className="py-2">
              {/* 名前から S7（プロジェクトの画面）へ移れる */}
              <Link
                href={`/projects/${p.id}`}
                className="text-blue-600 underline"
              >
                {p.name}
              </Link>
            </td>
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

// 並びは API の順（登録順）
function TagTable({
  tags,
  onUpdated,
}: {
  tags: TagRowData[];
  onUpdated: () => void;
}) {
  return (
    <table className="w-full text-left">
      <thead>
        <tr className="border-b">
          <th className="py-2">名前</th>
          <th className="py-2">キーワード</th>
          <th className="py-2">操作</th>
        </tr>
      </thead>
      <tbody>
        {tags.map((tag) => (
          <TagRow key={tag.id} tag={tag} onUpdated={onUpdated} />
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
