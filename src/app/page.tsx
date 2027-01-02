"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { previousBusinessDayIfHoliday } from "@/lib/business-day";
import { formatDateJa, getTodayInTokyo } from "@/lib/date";
import {
  groupCalendarItems,
  type CalendarItem,
} from "@/lib/google-calendar-read";
import { MEETING_LOOKAHEAD_DAYS, selectUpcomingMeetings } from "@/lib/meetings";
import {
  classifyTodayTasks,
  FOLLOW_UP_LEAD_DAYS,
  getConfirmDate,
  type TodayBuckets,
  type TodayTaskStatus,
} from "@/lib/today-tasks";

// GET /api/tasks が返すタスクのうち、S1 で使う項目
type TaskFromApi = {
  id: number;
  title: string;
  dueDate: string | null;
  followUpDate: string | null;
  assigneeId: number;
  status: TodayTaskStatus;
  project: { name: string; category: "WORK" | "PERSONAL" };
  assignee: { name: string };
};

// 振り分けに渡すタスク。休みの日に前倒しするのは、業務のプロジェクトのタスクだけ（ADR-027）
type TodayTask = TaskFromApi & { shiftOnHoliday: boolean };

// GET /api/people が返す人のうち、S1 で使う項目
type PersonFromApi = { id: number; isMe: boolean };

// GET /api/projects?status=IN_PROGRESS が返すプロジェクトのうち、S1 で使う項目（ミーティングの箱）
type ProjectFromApi = {
  id: number;
  name: string;
  status: "IN_PROGRESS" | "FINISHED";
  nextMeetingDate: string | null;
};

// GET /api/holidays が返す値のうち、S1 で使う項目（祝日の日付だけを使う）
type HolidaysFromApi = { holidays: { date: string }[] };

type LoadResult =
  | {
      ok: true;
      tasks: TodayTask[];
      meId: number;
      projects: ProjectFromApi[];
      holidays: ReadonlySet<string>;
      holidaysFailed: boolean; // 祝日だけ読めなかったとき true（空の集合で、土日だけで振り分ける）
      today: string;
    }
  | { ok: false; error: string };

// API からデータを取得する。
// 注意：res.json() の結果に型をつけるのは、この関数の中だけにする。
// ここは型のチェックが効かない境目で、API が実際に返す形と型が合っているかは、
// TypeScript では確かめられない（API の返す項目を変えたら、ここの型も合わせて直す）
async function loadTodayData(): Promise<LoadResult> {
  try {
    const [tasksRes, peopleRes, projectsRes, holidayDates] = await Promise.all([
      fetch("/api/tasks"),
      fetch("/api/people"),
      fetch("/api/projects?status=IN_PROGRESS"), // ミーティングの箱に使う
      loadHolidayDates(),
    ]);
    if (!tasksRes.ok || !peopleRes.ok || !projectsRes.ok) {
      return { ok: false, error: "データの取得に失敗しました" };
    }
    const tasks: TaskFromApi[] = await tasksRes.json();
    const people: PersonFromApi[] = await peopleRes.json();
    const projects: ProjectFromApi[] = await projectsRes.json();

    const me = people.find((p) => p.isMe);
    if (me === undefined) {
      // API（POST /api/tasks）と同じ文言
      return { ok: false, error: "自分（isMe）の人が登録されていません" };
    }

    // 「今日」は、データを取得するたびに、ブラウザで現在時刻から求める
    return {
      ok: true,
      tasks: tasks.map((task) => ({
        ...task,
        shiftOnHoliday: task.project.category === "WORK",
      })),
      meId: me.id,
      projects,
      holidays: new Set(holidayDates ?? []),
      holidaysFailed: holidayDates === null,
      today: getTodayInTokyo(new Date()),
    };
  } catch {
    // サーバーにつながらないときなど。返事が JSON でないときも、ここに来る（LatestRecord と同じ）
    return { ok: false, error: "データの取得に失敗しました" };
  }
}

// 祝日の日付を取得する。失敗したら（つながらない・200 以外・JSON でない）null を返し、例外は投げない。
// 祝日が読めなくても、画面全体はエラーにせず、土日だけで振り分けるため
async function loadHolidayDates(): Promise<string[] | null> {
  try {
    const res = await fetch("/api/holidays");
    if (!res.ok) return null;
    const data: HolidaysFromApi = await res.json();
    return data.holidays.map((h) => h.date);
  } catch {
    return null;
  }
}

// 予定（Google カレンダー）の箱の状態。connected が false なら箱を出さない（hidden）
type CalendarState =
  | { kind: "loading" }
  | { kind: "hidden" }
  | { kind: "ok"; events: CalendarItem[] }
  | { kind: "error"; error: string };

const CALENDAR_ERROR = "Google カレンダーの予定を読み込めませんでした";

// GET /api/google/events を読む（ADR-028）。タスクの読み込みとは別に行い、失敗しても例外は投げない。
// 注意：res.json() の結果に型をつけるのは、この関数の中だけにする（loadTodayData と同じ）
async function loadCalendar(): Promise<CalendarState> {
  try {
    const res = await fetch("/api/google/events");
    if (!res.ok) {
      const body: { error?: string } = await res.json();
      return { kind: "error", error: body.error ?? CALENDAR_ERROR };
    }
    const data: { connected: boolean; events: CalendarItem[] } =
      await res.json();
    return data.connected
      ? { kind: "ok", events: data.events }
      : { kind: "hidden" };
  } catch {
    // サーバーにつながらないとき・返事が JSON でないとき
    return { kind: "error", error: CALENDAR_ERROR };
  }
}

// GET /api/google/status を読み、ページの上に出す赤字の文を返す。出すものがない・読めないときは null。
// 連携が切れていればその文、そうでなければ最後の同期（書き込み）の失敗の文
async function loadGoogleAlert(): Promise<string | null> {
  try {
    const res = await fetch("/api/google/status");
    if (!res.ok) return null;
    const status: { invalidAt: string | null; lastSyncError: string | null } =
      await res.json();
    if (status.invalidAt !== null) return "Google との連携が切れました。";
    return status.lastSyncError;
  } catch {
    return null;
  }
}

export default function TodayPage() {
  const [result, setResult] = useState<LoadResult | null>(null);
  // Google カレンダーの読み込みは、タスクの読み込みと別に持つ（Google が遅くても、タスクの表示を待たせない）
  const [calendar, setCalendar] = useState<CalendarState>({ kind: "loading" });
  const [googleAlert, setGoogleAlert] = useState<string | null>(null);

  useEffect(() => {
    loadTodayData().then(setResult);
    loadCalendar().then(setCalendar);
    loadGoogleAlert().then(setGoogleAlert);
  }, []);

  if (result === null) {
    return <p className="p-4 md:p-8">読み込み中…</p>;
  }
  if (!result.ok) {
    return <p className="p-4 md:p-8 text-danger">{result.error}</p>;
  }

  const buckets: TodayBuckets<TodayTask> = classifyTodayTasks(
    result.tasks,
    result.meId,
    result.today,
    result.holidays,
  );
  const meetings = selectUpcomingMeetings(
    result.projects,
    result.today,
    MEETING_LOOKAHEAD_DAYS,
  );

  return (
    <main className="p-4 md:p-8 wrap-break-word md:wrap-normal">
      <h1 className="mb-1 text-2xl font-bold">今日</h1>
      <p className="mb-6 text-sm text-muted">
        {formatDateJa(result.today, result.today)}
      </p>
      {result.holidaysFailed && (
        <p className="mb-4 text-danger">
          祝日を読み込めませんでした（土日だけで振り分けています）
        </p>
      )}
      {googleAlert !== null && (
        <p className="mb-4 text-danger">
          {googleAlert}
          <Link href="/settings?tab=google" className="ml-2 underline">
            設定を開く
          </Link>
        </p>
      )}

      {/* スマホ（幅 768px 未満）では1列にし、「自分の作業」→「依頼の確認」の順に並べる */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-8">
        <section>
          <h2 className="mb-3 text-lg font-bold">自分の作業</h2>
          {/* 日付の表示には、振り分けと同じ「今日」（result.today）を使う */}
          <Box
            title="期限切れ"
            warning
            tasks={buckets.overdue}
            today={result.today}
            holidays={result.holidays}
            showDueDate
          />
          <Box
            title="今日"
            tasks={buckets.today}
            today={result.today}
            holidays={result.holidays}
            showDueDate
          />
          <Box
            title="今週"
            tasks={buckets.thisWeek}
            today={result.today}
            holidays={result.holidays}
            showDueDate
          />
          <Box
            title="期日未設定"
            tasks={buckets.noDueDate}
            today={result.today}
          />
        </section>

        <section>
          <h2 className="mb-3 text-lg font-bold">依頼の確認</h2>
          <ConfirmBox
            title="確認日が来た依頼"
            tasks={buckets.toConfirm}
            today={result.today}
          />
          <CalendarBox state={calendar} today={result.today} />
          <MeetingBox projects={meetings} today={result.today} />
        </section>
      </div>
    </main>
  );
}

// 左「自分の作業」の箱。期日を出す箱では、期日が休みなら、振り分けに使った前の営業日も出す（ADR-026）
function Box({
  title,
  tasks,
  today,
  holidays = new Set(),
  showDueDate = false,
  warning = false,
}: {
  title: string;
  tasks: TodayTask[];
  today: string;
  holidays?: ReadonlySet<string>;
  showDueDate?: boolean;
  warning?: boolean; // タスクがあるとき、見出しを警告の色にする（期限切れ）
}) {
  return (
    <div className="mb-4 border p-3">
      <h3
        className={`mb-2 font-bold ${warning && tasks.length > 0 ? "text-danger" : ""}`}
      >
        {title}（{tasks.length}）
      </h3>
      {tasks.length === 0 ? (
        <p className="text-sm">なし</p>
      ) : (
        <ul>
          {tasks.map((task) => (
            <li key={task.id} className="border-t py-1 text-sm">
              <Link
                href={`/tasks/${task.id}`}
                className="font-medium text-accent underline"
              >
                {task.title}
              </Link>
              <span className="ml-2">{task.project.name}</span>
              {showDueDate && task.dueDate !== null && (
                <span className="ml-2">
                  期日 {formatDateJa(task.dueDate, today)}
                  {/* 個人のプロジェクトのタスクは前倒ししないので、注記も出さない */}
                  {task.shiftOnHoliday && (
                    <BusinessDayNote
                      dueDate={task.dueDate}
                      holidays={holidays}
                      today={today}
                    />
                  )}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// 期日が休みのときだけ「（前の営業日 12/18（金））」を出す。休みでなければ何も出さない
function BusinessDayNote({
  dueDate,
  holidays,
  today,
}: {
  dueDate: string;
  holidays: ReadonlySet<string>;
  today: string;
}) {
  const actual = previousBusinessDayIfHoliday(dueDate, holidays);
  if (actual === dueDate) return null;
  return <>（前の営業日 {formatDateJa(actual, today)}）</>;
}

// 右「依頼の確認」の箱
function ConfirmBox({
  title,
  tasks,
  today,
}: {
  title: string;
  tasks: TaskFromApi[];
  today: string;
}) {
  return (
    <div className="mb-4 border p-3">
      <h3 className="mb-2 font-bold">
        {title}（{tasks.length}）
      </h3>
      {tasks.length === 0 ? (
        <p className="text-sm">なし</p>
      ) : (
        <ul>
          {tasks.map((task) => {
            const confirm = getConfirmDate(task);
            return (
              <li key={task.id} className="border-t py-1 text-sm">
                {/* 1行目：タイトル・プロジェクト・担当者・確認日 */}
                <div>
                  <Link
                    href={`/tasks/${task.id}`}
                    className="font-medium text-accent underline"
                  >
                    {task.title}
                  </Link>
                  <span className="ml-2">{task.project.name}</span>
                  <span className="ml-2">{task.assignee.name}</span>
                  {confirm !== null && (
                    <span className="ml-2">
                      確認日 {formatDateJa(confirm.date, today)}
                      {confirm.source === "auto" &&
                        `（期日の${FOLLOW_UP_LEAD_DAYS}日前）`}
                    </span>
                  )}
                </div>
                {/* 2行目：期日（期日がないタスクでは出さない） */}
                {task.dueDate !== null && (
                  <div>期日 {formatDateJa(task.dueDate, today)}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// 右の「ミーティング」の箱（F16）。今日から MEETING_LOOKAHEAD_DAYS 日後までの、進行中のプロジェクトのミーティングを日付順に出す
function MeetingBox({
  projects,
  today,
}: {
  projects: ProjectFromApi[];
  today: string;
}) {
  return (
    <div className="mb-4 border p-3">
      <h3 className="mb-2 font-bold">ミーティング（{projects.length}）</h3>
      {projects.length === 0 ? (
        <p className="text-sm">なし</p>
      ) : (
        <ul>
          {projects.map((project) => (
            <li key={project.id} className="border-t py-1 text-sm">
              <Link
                href={`/projects/${project.id}`}
                className="font-medium text-accent underline"
              >
                {project.name}
              </Link>
              {/* selectUpcomingMeetings が日付のあるものだけを返すので、null にはならない */}
              {project.nextMeetingDate !== null && (
                <span className="ml-2">
                  {formatDateJa(project.nextMeetingDate, today)}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// 右の「予定（Google カレンダー）」の箱（ADR-028）。メインのカレンダーの今日〜7日先の予定を、日付ごとに出す
function CalendarBox({
  state,
  today,
}: {
  state: CalendarState;
  today: string;
}) {
  if (state.kind === "hidden") return null;

  return (
    <div className="mb-4 border p-3">
      <h3 className="mb-2 font-bold">予定（Google カレンダー）</h3>
      {state.kind === "loading" ? (
        <p className="text-sm">読み込み中…</p>
      ) : state.kind === "error" ? (
        <p className="text-sm text-danger">{state.error}</p>
      ) : state.events.length === 0 ? (
        <p className="text-sm">なし</p>
      ) : (
        groupCalendarItems(state.events, today).map((group) => (
          <div key={group.date} className="mb-2">
            <h4 className="text-sm font-medium">
              {formatDateJa(group.date, today)}
            </h4>
            <ul>
              {group.items.map((item) => (
                <li key={item.id} className="border-t py-1 text-sm">
                  <span className="mr-2">
                    {item.allDay
                      ? "終日"
                      : `${item.startTime}〜${item.endTime ?? ""}`}
                  </span>
                  {item.link !== null ? (
                    <a
                      href={item.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-accent underline"
                    >
                      {item.title}
                    </a>
                  ) : (
                    item.title
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </div>
  );
}
