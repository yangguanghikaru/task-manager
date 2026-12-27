import { Suspense } from "react";
import SearchView from "./SearchView";

// SearchView は useSearchParams を使うので、<Suspense> で囲む（囲まないと build が失敗する。tasks/page.tsx と同じ）
export default function SearchPage() {
  return (
    <Suspense fallback={<p className="p-4 md:p-8">読み込み中…</p>}>
      <SearchView />
    </Suspense>
  );
}
