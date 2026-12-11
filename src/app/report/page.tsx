import ReportView from "./ReportView";

// S5 進捗報告（ADR-023）。ReportView は useSearchParams を使わないので、<Suspense> で囲まなくてよい
export default function ReportPage() {
  return <ReportView />;
}
