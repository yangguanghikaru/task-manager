import { Suspense } from "react";
import TasksView from "./TasksView";

// TasksView は useSearchParams を使うので、<Suspense> で囲む（囲まないと build が失敗する）
export default function TasksPage() {
  return (
    <Suspense fallback={<p className="p-4 md:p-8">読み込み中…</p>}>
      <TasksView />
    </Suspense>
  );
}
