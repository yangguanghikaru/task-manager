import { Suspense } from "react";
import SettingsView from "./SettingsView";

// SettingsView は useSearchParams を使うので、<Suspense> で囲む（囲まないと build が失敗する）
export default function SettingsPage() {
  return (
    <Suspense fallback={<p className="p-4 md:p-8">読み込み中…</p>}>
      <SettingsView />
    </Suspense>
  );
}
