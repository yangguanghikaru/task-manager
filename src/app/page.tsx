"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import MmdDancer from "@/components/mmd/MmdDancer";
import { previousBusinessDayIfHoliday } from "@/lib/business-day";
import { formatDateJa, formatMonthDayJa, getTodayInTokyo } from "@/lib/date";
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

// GET /api/projects?status=IN_PROGRESS が返すプロジェクトのうち、S1 で使う項目（ミーティングの組）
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
      fetch("/api/projects?status=IN_PROGRESS"), // ミーティングの組に使う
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

// 予定（Google カレンダー）の組の状態。connected が false なら組を出さない（hidden）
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

// MmdDancer（背景の MMD）は、読み込み中・エラー・タスクの表示のどれに替わっても同じ場所に残るように、中身の外に置く。
// 中身のそれぞれの return に置くと、表示が替わるときに作り直され、モデルを2回読み込む
export default function TodayPage() {
  return (
    <>
      <MmdDancer />
      <TodayContent />
    </>
  );
}

function TodayContent() {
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

  const { monthDay, weekday } = formatMonthDayJa(result.today);

  return (
    // 幅は、中身が最大 1240px（左右の余白 2rem ずつを足した値）
    <main className="mx-auto w-full max-w-[calc(1240px+4rem)] p-4 wrap-break-word md:p-8">
      <h1 className="mb-6 flex flex-wrap items-baseline gap-x-4 text-[44px] leading-tight md:mb-10 md:text-[72px]">
        {monthDay} <span className="text-[0.4em] text-muted">{weekday}</span>
      </h1>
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

      <section className="mb-12 md:mb-16">
        <h2 className={H2_CLASS}>自分の作業</h2>
        {/* 日付の表示には、振り分けと同じ「今日」（result.today）を使う */}
        <MyTaskGroup
          title="期限切れ"
          tone="danger"
          tasks={buckets.overdue}
          today={result.today}
          holidays={result.holidays}
        />
        <MyTaskGroup
          title="今日"
          tone="accent"
          tasks={buckets.today}
          today={result.today}
          holidays={result.holidays}
        />
        <MyTaskGroup
          title="今週"
          tasks={buckets.thisWeek}
          today={result.today}
          holidays={result.holidays}
        />
        {/* 期日がないので、日付は出ない */}
        <MyTaskGroup
          title="期日未設定"
          tasks={buckets.noDueDate}
          today={result.today}
          holidays={result.holidays}
        />
      </section>

      <section>
        <h2 className={H2_CLASS}>依頼の確認</h2>
        <ConfirmGroup tasks={buckets.toConfirm} today={result.today} />
        <CalendarGroup state={calendar} today={result.today} />
        <MeetingGroup projects={meetings} today={result.today} />
      </section>
    </main>
  );
}

const H2_CLASS = "mb-4 text-[26px] leading-tight md:mb-6 md:text-[32px]";

// 題名のリンク。下線は付けず、マウスを乗せたときとキーボードで選んだときに強調の色にする
const TITLE_LINK_CLASS = "hover:text-accent focus-visible:text-accent";

// 日付の色。指定がなければ補助の文字
type DateTone = "muted" | "accent" | "danger";
const DATE_TONE_CLASS: Record<DateTone, string> = {
  muted: "text-muted",
  accent: "text-accent",
  danger: "text-danger",
};

// 中で折り返さない文字。入りきらないときは、かたまりのまま次の行へ移る（かっこの途中で折れないようにする）
function NoBreak({ children }: { children: ReactNode }) {
  return <span className="inline-block whitespace-nowrap">{children}</span>;
}

// 1つの組。PC は左に組の名前と件数、右に行。スマホは名前の下に行を並べる
function Group({
  title,
  count,
  warning = false,
  children,
}: {
  title: ReactNode;
  count?: number; // 省くと件数を出さない（予定の読み込み中・読めなかったとき）
  warning?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="mb-8 md:grid md:grid-cols-[220px_minmax(0,1fr)]">
      <h3 className="pb-2 text-lg md:py-3 md:pr-4">
        <span className={warning ? "text-danger" : ""}>{title}</span>{" "}
        {count !== undefined && (
          <span className="ml-1 text-muted">{count}</span>
        )}
      </h3>
      {children}
    </div>
  );
}

// 行の代わりに出す文（「なし」・読み込み中・エラー）。行と同じ位置に出す
function GroupMessage({
  error = false,
  children,
}: {
  error?: boolean;
  children: ReactNode;
}) {
  return (
    <p
      className={`border-t py-3 text-sm md:text-[15px] ${error ? "text-danger" : "text-muted"}`}
    >
      {children}
    </p>
  );
}

// 1つの行。PC は「題名／補足／日付」の3列、スマホは1段目に題名、2段目の左に補足、右に日付。
// 補足や日付がない行でも列の位置がずれないように、日付の列は番号で決める
function Row({
  title,
  note,
  date,
  dateTone = "muted",
}: {
  title: ReactNode;
  note?: ReactNode;
  date?: ReactNode;
  dateTone?: DateTone;
}) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_fit-content(65%)] items-baseline gap-x-4 gap-y-1 border-t py-3 md:grid-cols-[minmax(0,5fr)_minmax(0,3fr)_minmax(0,4fr)]">
      <div className="col-span-2 text-[17px] font-bold md:col-span-1 md:text-[20px]">
        {title}
      </div>
      {note !== undefined && (
        <div className="text-sm text-muted md:text-[15px]">{note}</div>
      )}
      {date !== undefined && (
        <div
          className={`col-start-2 text-right text-sm md:col-start-3 md:text-[15px] ${DATE_TONE_CLASS[dateTone]}`}
        >
          {date}
        </div>
      )}
    </li>
  );
}

// 「自分の作業」の組。期日が休みなら、振り分けに使った前の営業日も出す（ADR-026）
function MyTaskGroup({
  title,
  tasks,
  today,
  holidays,
  tone = "muted",
}: {
  title: string;
  tasks: TodayTask[];
  today: string;
  holidays: ReadonlySet<string>;
  tone?: DateTone; // 日付の色。danger なら、タスクがあるとき組の名前も警告の色にする（期限切れ）
}) {
  return (
    <Group
      title={title}
      count={tasks.length}
      warning={tone === "danger" && tasks.length > 0}
    >
      {tasks.length === 0 ? (
        <GroupMessage>なし</GroupMessage>
      ) : (
        <ul>
          {tasks.map((task) => (
            <Row
              key={task.id}
              title={
                <Link href={`/tasks/${task.id}`} className={TITLE_LINK_CLASS}>
                  {task.title}
                </Link>
              }
              note={task.project.name}
              dateTone={tone}
              date={
                task.dueDate === null ? undefined : (
                  <>
                    期日 {formatDateJa(task.dueDate, today)}
                    {/* 個人のプロジェクトのタスクは前倒ししないので、注記も出さない */}
                    {task.shiftOnHoliday && (
                      <BusinessDayNote
                        dueDate={task.dueDate}
                        holidays={holidays}
                        today={today}
                      />
                    )}
                  </>
                )
              }
            />
          ))}
        </ul>
      )}
    </Group>
  );
}

// 期日が休みのときだけ、2行目に「（前の営業日 12/18（金））」を出す。休みでなければ何も出さない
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
  return (
    <span className="block">（前の営業日 {formatDateJa(actual, today)}）</span>
  );
}

// 「依頼の確認」の、確認日が来た依頼の組
function ConfirmGroup({
  tasks,
  today,
}: {
  tasks: TaskFromApi[];
  today: string;
}) {
  return (
    <Group title="確認日が来た依頼" count={tasks.length}>
      {tasks.length === 0 ? (
        <GroupMessage>なし</GroupMessage>
      ) : (
        <ul>
          {tasks.map((task) => {
            const confirm = getConfirmDate(task);
            return (
              <Row
                key={task.id}
                title={
                  <Link href={`/tasks/${task.id}`} className={TITLE_LINK_CLASS}>
                    {task.title}
                  </Link>
                }
                note={
                  <>
                    {task.project.name}{" "}
                    <span className="ml-2">{task.assignee.name}</span>
                  </>
                }
                date={
                  <>
                    {confirm !== null && (
                      <span className="block">
                        確認日 {formatDateJa(confirm.date, today)}
                        {confirm.source === "auto" && (
                          <NoBreak>{`（期日の${FOLLOW_UP_LEAD_DAYS}日前）`}</NoBreak>
                        )}
                      </span>
                    )}
                    {/* 2行目：期日（期日がないタスクでは出さない） */}
                    {task.dueDate !== null && (
                      <span className="block">
                        期日 {formatDateJa(task.dueDate, today)}
                      </span>
                    )}
                  </>
                }
              />
            );
          })}
        </ul>
      )}
    </Group>
  );
}

// 「ミーティング」の組（F16）。今日から MEETING_LOOKAHEAD_DAYS 日後までの、進行中のプロジェクトのミーティングを日付順に出す
function MeetingGroup({
  projects,
  today,
}: {
  projects: ProjectFromApi[];
  today: string;
}) {
  return (
    <Group title="ミーティング" count={projects.length}>
      {projects.length === 0 ? (
        <GroupMessage>なし</GroupMessage>
      ) : (
        <ul>
          {projects.map((project) => (
            <Row
              key={project.id}
              title={
                <Link
                  href={`/projects/${project.id}`}
                  className={TITLE_LINK_CLASS}
                >
                  {project.name}
                </Link>
              }
              // selectUpcomingMeetings が日付のあるものだけを返すので、null にはならない
              date={
                project.nextMeetingDate === null
                  ? undefined
                  : formatDateJa(project.nextMeetingDate, today)
              }
            />
          ))}
        </ul>
      )}
    </Group>
  );
}

// 「予定（Google カレンダー）」の組（ADR-028）。メインのカレンダーの今日〜7日先の予定を、日付の順に出す
function CalendarGroup({
  state,
  today,
}: {
  state: CalendarState;
  today: string;
}) {
  if (state.kind === "hidden") return null;

  return (
    <Group
      title={
        <>
          予定<NoBreak>（Google カレンダー）</NoBreak>
        </>
      }
      count={state.kind === "ok" ? state.events.length : undefined}
    >
      {state.kind === "loading" ? (
        <GroupMessage>読み込み中…</GroupMessage>
      ) : state.kind === "error" ? (
        <GroupMessage error>{state.error}</GroupMessage>
      ) : state.events.length === 0 ? (
        <GroupMessage>なし</GroupMessage>
      ) : (
        <ul>
          {/* 日付は item.date でなく group.date を使う（前から続く終日の予定は、今日の日付で出すため） */}
          {groupCalendarItems(state.events, today).flatMap((group) =>
            group.items.map((item) => (
              <Row
                key={item.id}
                title={
                  item.link !== null ? (
                    <a
                      href={item.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={TITLE_LINK_CLASS}
                    >
                      {item.title}
                    </a>
                  ) : (
                    item.title
                  )
                }
                date={`${formatDateJa(group.date, today)} ${
                  item.allDay
                    ? "終日"
                    : `${item.startTime}〜${item.endTime ?? ""}`
                }`}
              />
            )),
          )}
        </ul>
      )}
    </Group>
  );
}
