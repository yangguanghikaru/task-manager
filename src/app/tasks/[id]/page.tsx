import { Suspense } from "react";
import TaskDetailView from "./TaskDetailView";

// TaskDetailView は useParams で id を読む。id は build の時点では分からない（generateStaticParams を使わない）ので、
// cacheComponents の下では <Suspense> で囲む（囲まないと build が失敗する。Next.js の docs の use-params.md）
export default function TaskDetailPage() {
  return (
    <Suspense fallback={<p className="p-4 md:p-8">読み込み中…</p>}>
      <TaskDetailView />
    </Suspense>
  );
}
