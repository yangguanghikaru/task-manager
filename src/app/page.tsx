"use client";

import { useEffect, useState } from "react";
import { getTodayInTokyo } from "@/lib/date";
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
  project: { name: string };
  assignee: { name: string };
};

// GET /api/people が返す人のうち、S1 で使う項目
type PersonFromApi = { id: number; isMe: boolean };

type LoadResult =
  | { ok: true; tasks: TaskFromApi[]; meId: number; today: string }
  | { ok: false; error: string };

// API からデータを取得する。
// 注意：res.json() の結果に型をつけるのは、この関数の中だけにする。
// ここは型のチェックが効かない境目で、API が実際に返す形と型が合っているかは、
// TypeScript では確かめられない（API の返す項目を変えたら、ここの型も合わせて直す）
async function loadTodayData(): Promise<LoadResult> {
  const [tasksRes, peopleRes] = await Promise.all([
    fetch("/api/tasks"),
    fetch("/api/people"),
  ]);
  if (!tasksRes.ok || !peopleRes.ok) {
    return { ok: false, error: "データの取得に失敗しました" };
  }
  const tasks: TaskFromApi[] = await tasksRes.json();
  const people: PersonFromApi[] = await peopleRes.json();

  const me = people.find((p) => p.isMe);
  if (me === undefined) {
    // API（POST /api/tasks）と同じ文言
    return { ok: false, error: "自分（isMe）の人が登録されていません" };
  }

  // 「今日」は、データを取得するたびに、ブラウザで現在時刻から求める
  return { ok: true, tasks, meId: me.id, today: getTodayInTokyo(new Date()) };
}

export default function TodayPage() {
  const [result, setResult] = useState<LoadResult | null>(null);

  useEffect(() => {
    loadTodayData().then(setResult);
  }, []);

  if (result === null) {
    return <p className="p-8">読み込み中…</p>;
  }
  if (!result.ok) {
    return <p className="p-8 text-red-500">{result.error}</p>;
  }

  const buckets: TodayBuckets<TaskFromApi> = classifyTodayTasks(
    result.tasks,
    result.meId,
    result.today,
  );

  return (
    <main className="p-8">
      <h1 className="mb-1 text-2xl font-bold">今日</h1>
      <p className="mb-6 text-sm">{result.today}</p>

      <div className="grid grid-cols-2 gap-8">
        <section>
          <h2 className="mb-3 text-lg font-bold">自分の作業</h2>
          <Box title="期限切れ" tasks={buckets.overdue} showDueDate />
          <Box title="今日" tasks={buckets.today} showDueDate />
          <Box title="今週" tasks={buckets.thisWeek} showDueDate />
          <Box title="期日未設定" tasks={buckets.noDueDate} />
        </section>

        <section>
          <h2 className="mb-3 text-lg font-bold">依頼の確認</h2>
          <ConfirmBox title="確認日が来た依頼" tasks={buckets.toConfirm} />
        </section>
      </div>
    </main>
  );
}

// 左「自分の作業」の箱
function Box({
  title,
  tasks,
  showDueDate = false,
}: {
  title: string;
  tasks: TaskFromApi[];
  showDueDate?: boolean;
}) {
  return (
    <div className="mb-4 rounded border p-3">
      <h3 className="mb-2 font-bold">
        {title}（{tasks.length}）
      </h3>
      {tasks.length === 0 ? (
        <p className="text-sm">なし</p>
      ) : (
        <ul>
          {tasks.map((task) => (
            <li key={task.id} className="border-t py-1 text-sm">
              <span className="font-medium">{task.title}</span>
              <span className="ml-2">{task.project.name}</span>
              {showDueDate && task.dueDate !== null && (
                <span className="ml-2">期日 {task.dueDate}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// 右「依頼の確認」の箱
function ConfirmBox({ title, tasks }: { title: string; tasks: TaskFromApi[] }) {
  return (
    <div className="mb-4 rounded border p-3">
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
                <span className="font-medium">{task.title}</span>
                <span className="ml-2">{task.project.name}</span>
                <span className="ml-2">{task.assignee.name}</span>
                {confirm !== null && (
                  <span className="ml-2">
                    確認日 {confirm.date}
                    {confirm.source === "auto" &&
                      `（期日の${FOLLOW_UP_LEAD_DAYS}日前）`}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
