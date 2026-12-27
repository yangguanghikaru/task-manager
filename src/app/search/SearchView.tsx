"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import TagFilterSelect, { type TagOption } from "@/components/TagFilterSelect";
import { TASK_STATUS_LABELS } from "@/lib/labels";
import {
  highlightParts,
  parseSearchQuery,
  type SearchResult,
} from "@/lib/search";
import { matchesTagFilter, resolveTagFilter } from "@/lib/task-list";

type LoadResult =
  | { ok: true; results: SearchResult[]; tags: TagOption[] }
  | { ok: false; error: string };

// API からデータを取得する（ReportView の loadReport と同じ形）。
// 注意：res.json() の結果に型をつけるのは、この関数の中だけにする。
// ここは型のチェックが効かない境目なので、API の返す項目を変えたら、ここの型も合わせて直す
async function loadSearch(q: string): Promise<LoadResult> {
  try {
    const [res, tagsRes] = await Promise.all([
      fetch(`/api/search?q=${encodeURIComponent(q)}`),
      fetch("/api/tags"), // 技術タグの絞り込みの選択肢（登録順）
    ]);
    if (!res.ok || !tagsRes.ok) {
      return { ok: false, error: "データの取得に失敗しました" };
    }
    const results: SearchResult[] = await res.json();
    const tags: TagOption[] = await tagsRes.json();
    return { ok: true, results, tags };
  } catch {
    // サーバーにつながらないときなど。返事が JSON でないときも、ここに来る（LatestRecord と同じ）
    return { ok: false, error: "データの取得に失敗しました" };
  }
}

// 検索語を <mark> で囲んで出す（HTML の文字列は作らない）
function Highlighted({ text, terms }: { text: string; terms: string[] }) {
  return (
    <>
      {highlightParts(text, terms).map((part, i) =>
        part.match ? <mark key={i}>{part.text}</mark> : part.text,
      )}
    </>
  );
}

// S4 検索結果。画面の状態は URL の q と tag だけに持つ（ADR-019 と同じ考え方）
export default function SearchView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const q = searchParams.get("q") ?? "";
  const terms = parseSearchQuery(q);
  const hasTerms = terms.length > 0;

  // どの q の結果かも持つ。q が変わったら、新しい結果が来るまで「読み込み中…」を出す
  const [loaded, setLoaded] = useState<{
    q: string;
    result: LoadResult;
  } | null>(null);

  useEffect(() => {
    // 検索語がない（q なし・空白だけ）ときは、API を呼ばない（呼んでも 400 になる）
    if (!hasTerms) return;
    // 前の q の返事があとから届いても、表示に使わない
    let ignore = false;
    loadSearch(q).then((result) => {
      if (!ignore) setLoaded({ q, result });
    });
    return () => {
      ignore = true;
    };
  }, [q, hasTerms]);

  if (!hasTerms) {
    return (
      <main className="p-4 md:p-8">
        <h1 className="mb-2 text-2xl font-bold">検索結果</h1>
        <p className="text-gray-500">検索語を入力してください</p>
      </main>
    );
  }
  if (loaded === null || loaded.q !== q) {
    return <p className="p-4 md:p-8">読み込み中…</p>;
  }
  const { result } = loaded;
  if (!result.ok) {
    return <p className="p-4 md:p-8 text-red-500">{result.error}</p>;
  }

  // タグの絞り込みは画面の側で行う（S2 と同じ関数。取り直さない）。不正な値・ないタグは「すべて」
  const tag = resolveTagFilter(searchParams.get("tag"), result.tags);
  const results = result.results.filter((item) =>
    matchesTagFilter(item.tags, tag),
  );

  // URL の tag だけを変える（null は外す）。replace は「戻る」の履歴を増やさない（S2 と同じ）
  function replaceTag(value: string | null) {
    const params = new URLSearchParams(window.location.search);
    if (value === null) params.delete("tag");
    else params.set("tag", value);
    router.replace(`/search?${params.toString()}`, { scroll: false });
  }

  return (
    <main className="p-4 md:p-8">
      <h1 className="mb-2 text-2xl font-bold">検索結果</h1>
      <div className="mb-2 w-60">
        <TagFilterSelect value={tag} tags={result.tags} onChange={replaceTag} />
      </div>
      <p className="mb-4 text-gray-500">
        「{q}」の検索結果 {results.length} 件
      </p>
      {results.length === 0 ? (
        <p className="text-gray-500">見つかりませんでした</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {results.map((item) => (
            <li key={item.id}>
              <Link
                href={`/tasks/${item.id}`}
                className="block rounded border p-4 hover:bg-gray-50"
              >
                <p className="font-bold">
                  <Highlighted text={item.title} terms={terms} />
                </p>
                <p className="text-sm text-gray-500">
                  {item.projectName}・{TASK_STATUS_LABELS[item.status]}
                  {item.tags.length > 0 &&
                    `・${item.tags.map((t) => t.name).join("、")}`}
                </p>
                {item.excerpt !== null && (
                  <p className="mt-1 text-sm">
                    <Highlighted text={item.excerpt} terms={terms} />
                  </p>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
