import { Suspense } from "react";
import ProjectView from "./ProjectView";

// ProjectView は useParams で id を読む。id は build の時点では分からない（generateStaticParams を使わない）ので、
// cacheComponents の下では <Suspense> で囲む（S3 の /tasks/[id] と同じ）
export default function ProjectPage() {
  return (
    <Suspense fallback={<p className="p-4 md:p-8">読み込み中…</p>}>
      <ProjectView />
    </Suspense>
  );
}
