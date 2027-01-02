"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  PROJECT_CATEGORY_LABELS,
  PROJECT_PHASE_LABELS,
  PROJECT_STATUS_LABELS,
  type ProjectStatusValue,
} from "@/lib/labels";
import ReloadError, { RELOAD_ERROR } from "@/components/ReloadError";
import { formatDateJa, formatDateTimeJa, getTodayInTokyo } from "@/lib/date";
import {
  HOLIDAY_IMPORT_STALE_DAYS,
  isHolidayImportStale,
} from "@/lib/holiday-import";
import type {
  ProjectCategoryValue,
  ProjectPhaseValue,
} from "@/lib/master-validation";
import PersonForm from "./PersonForm";
import GoogleTab from "./GoogleTab";
import MmdTab from "./MmdTab";
import { googleCallbackMessage } from "./google-tab";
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
  category: ProjectCategoryValue;
};

type PersonRow = { id: number; name: string; isMe: boolean };

// GET /api/holidays が返す値（祝日は日付の昇順）
type HolidaysData = {
  holidays: { date: string; name: string }[];
  lastImportedAt: string | null;
};

type LoadResult =
  | {
      ok: true;
      projects: ProjectRow[];
      people: PersonRow[];
      tags: TagRowData[];
      holidays: HolidaysData;
    }
  | { ok: false; error: string };

// API からデータを取得する（S2 の loadTasks と同じ形）。終了したプロジェクトも含める。
// 注意：res.json() の結果に型をつけるのは、この関数の中だけにする。
// ここは型のチェックが効かない境目なので、API の返す項目を変えたら、ここの型も合わせて直す
async function loadMasters(): Promise<LoadResult> {
  try {
    const [projectsRes, peopleRes, tagsRes, holidaysRes] = await Promise.all([
      fetch("/api/projects"),
      fetch("/api/people"),
      fetch("/api/tags"),
      fetch("/api/holidays"),
    ]);
    if (!projectsRes.ok || !peopleRes.ok || !tagsRes.ok || !holidaysRes.ok) {
      return { ok: false, error: "データの取得に失敗しました" };
    }
    const projects: ProjectRow[] = await projectsRes.json();
    const people: PersonRow[] = await peopleRes.json();
    const tags: TagRowData[] = await tagsRes.json();
    const holidays: HolidaysData = await holidaysRes.json();
    return { ok: true, projects, people, tags, holidays };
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
    return <p className="p-4 md:p-8">読み込み中…</p>;
  }
  if (!result.ok) {
    return <p className="p-4 md:p-8 text-danger">{result.error}</p>;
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
  // people・tags・holidays・google・mmd 以外の値は、エラーにせず「プロジェクト」にする
  const tab = searchParams.get("tab");
  const isPeople = tab === "people";
  const isTags = tab === "tags";
  const isHolidays = tab === "holidays";
  const isGoogle = tab === "google";
  const isMmd = tab === "mmd";
  // Google との連携から戻ってきたときの文（/settings?tab=google&google=…。ADR-028）
  const callbackMessage = googleCallbackMessage(searchParams.get("google"));

  return (
    <main className="p-4 md:p-8">
      <h1 className="mb-4 text-2xl font-bold">設定</h1>
      <ReloadError message={reloadError} />
      {callbackMessage && (
        <p className={`mb-4 ${CALLBACK_TONE_CLASS[callbackMessage.tone]}`}>
          {callbackMessage.text}
        </p>
      )}

      <nav aria-label="設定の種類" className="mb-4 flex gap-6">
        <TabLink
          href="/settings"
          label="プロジェクト"
          selected={!isPeople && !isTags && !isHolidays && !isGoogle && !isMmd}
        />
        <TabLink href="/settings?tab=people" label="人" selected={isPeople} />
        <TabLink href="/settings?tab=tags" label="技術タグ" selected={isTags} />
        <TabLink
          href="/settings?tab=holidays"
          label="祝日"
          selected={isHolidays}
        />
        <TabLink
          href="/settings?tab=google"
          label="Google カレンダー"
          selected={isGoogle}
        />
        <TabLink href="/settings?tab=mmd" label="MMD" selected={isMmd} />
      </nav>

      {isMmd ? (
        <MmdTab />
      ) : isGoogle ? (
        <GoogleTab />
      ) : isHolidays ? (
        <HolidayStatus data={result.holidays} />
      ) : isTags ? (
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

// 連携から戻ってきたときの文の色（成功は緑、キャンセルは灰色、失敗は赤）
const CALLBACK_TONE_CLASS = {
  success: "text-foreground",
  info: "text-muted",
  error: "text-danger",
} as const;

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
      className={
        selected ? "font-bold text-accent underline" : "hover:underline"
      }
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
          <th className="py-2 text-muted">名前</th>
          <th className="py-2 text-muted">区分</th>
          <th className="py-2 text-muted">フェーズ</th>
          <th className="py-2 text-muted">PL 名</th>
          <th className="py-2 text-muted">ステータス</th>
          <th className="py-2 text-muted">操作</th>
        </tr>
      </thead>
      <tbody>
        {projects.map((p) => (
          <tr key={p.id} className="border-b">
            <td className="py-2">
              {/* 名前から S7（プロジェクトの画面）へ移れる */}
              <Link
                href={`/projects/${p.id}`}
                className="text-accent underline"
              >
                {p.name}
              </Link>
            </td>
            <td className="py-2">{PROJECT_CATEGORY_LABELS[p.category]}</td>
            {/* 個人のプロジェクトは、フェーズと PL 名を使わない（ADR-027） */}
            <td className="py-2">
              {p.category === "PERSONAL" ? "—" : PROJECT_PHASE_LABELS[p.phase]}
            </td>
            <td className="py-2">
              {p.category === "PERSONAL" ? "—" : (p.plName ?? "—")}
            </td>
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
          <th className="py-2 text-muted">名前</th>
          <th className="py-2 text-muted">キーワード</th>
          <th className="py-2 text-muted">操作</th>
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

// 祝日の取り込みの状態（ADR-025）。祝日の一覧は出さない
function HolidayStatus({ data }: { data: HolidaysData }) {
  // 表示のたびに、ブラウザで現在時刻から求める（S1 の「今日」と同じ）
  const now = new Date();
  const today = getTodayInTokyo(now);
  const { holidays, lastImportedAt } = data;

  return (
    <div className="text-sm">
      {holidays.length === 0 || lastImportedAt === null ? (
        <p className="mb-2 text-danger">
          まだ取り込まれていません。npm run import-holidays を実行してください
        </p>
      ) : (
        <>
          <dl className="mb-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt className="text-muted">最後に取り込んだ日時</dt>
            <dd>{formatDateTimeJa(lastImportedAt, today)}</dd>
            <dt className="text-muted">件数</dt>
            <dd>{holidays.length} 件</dd>
            <dt className="text-muted">期間</dt>
            {/* API が日付の昇順で返すので、最初と最後が期間になる */}
            <dd>
              {formatDateJa(holidays[0].date, today)}〜
              {formatDateJa(holidays[holidays.length - 1].date, today)}
            </dd>
          </dl>
          {isHolidayImportStale(
            lastImportedAt,
            now,
            HOLIDAY_IMPORT_STALE_DAYS,
          ) && (
            <p className="mb-2 text-danger">
              {`最後の取り込みから${HOLIDAY_IMPORT_STALE_DAYS}日以上たっています。タスク スケジューラの実行結果と logs/import-holidays.log を確かめてください`}
            </p>
          )}
        </>
      )}
      {/* JSX で文を行に分けると、行の間に空白が入るので、文字列として1つに書く */}
      <p>
        {
          "取り込みは npm run import-holidays（タスク スケジューラで月1回、scripts/import-holidays.bat）"
        }
      </p>
    </div>
  );
}

function PersonTable({ people }: { people: PersonRow[] }) {
  return (
    <table className="w-full text-left">
      <thead>
        <tr className="border-b">
          <th className="py-2 text-muted">名前</th>
          <th className="py-2 text-muted">自分</th>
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
