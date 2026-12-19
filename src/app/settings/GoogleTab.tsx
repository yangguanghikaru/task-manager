"use client";

import { useEffect, useRef, useState } from "react";
import { formatDateTimeJa, getTodayInTokyo } from "@/lib/date";
import { sendRequest } from "@/lib/request";
import {
  estimateGoogleExpiry,
  googleStatusKind,
  type GoogleStatusData,
} from "./google-tab";

type StatusResult =
  { ok: true; status: GoogleStatusData } | { ok: false; error: string };

const STATUS_ERROR = "連携の状態の取得に失敗しました";

// GET /api/google/status を読む。失敗したら、API のエラー文（例：Google の設定がない）か、決まった文を返す。
// 注意：res.json() の結果に型をつけるのは、この関数の中だけにする（loadMasters と同じ）
async function loadStatus(): Promise<StatusResult> {
  try {
    const res = await fetch("/api/google/status");
    if (!res.ok) {
      const body: { error?: string } = await res.json();
      return { ok: false, error: body.error ?? STATUS_ERROR };
    }
    const status: GoogleStatusData = await res.json();
    return { ok: true, status };
  } catch {
    // サーバーにつながらないとき・返事が JSON でないとき
    return { ok: false, error: STATUS_ERROR };
  }
}

type SyncCounts = { created: number; updated: number; deleted: number };

// S6 の「Google カレンダー」タブ（ADR-028）。連携の状態と、連携・再連携・今すぐ同期・解除
export default function GoogleTab() {
  const [result, setResult] = useState<StatusResult | null>(null);
  // 今すぐ同期の結果の文と、失敗の文
  const [syncMessage, setSyncMessage] = useState("");
  const [actionError, setActionError] = useState("");
  // 送っている間だけ true。表示には state、2回目を止める判定には ref を使う（useSaveRequest と同じ理由）
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  useEffect(() => {
    loadStatus().then(setResult);
  }, []);

  function reload() {
    loadStatus().then(setResult);
  }

  async function handleSync() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setSyncMessage("");
    setActionError("");
    const res = await sendRequest<SyncCounts>("/api/google/sync", {
      method: "POST",
      defaultError: "同期に失敗しました",
    });
    busyRef.current = false;
    setBusy(false);
    if (res.ok && res.data !== null) {
      const { created, updated, deleted } = res.data;
      setSyncMessage(
        `作成 ${created} 件・更新 ${updated} 件・削除 ${deleted} 件`,
      );
    } else if (!res.ok) {
      setActionError(res.error);
    }
    reload();
  }

  async function handleDisconnect() {
    if (busyRef.current) return;
    if (
      !window.confirm(
        "Google との連携を解除しますか？カレンダーの予定は残ります",
      )
    ) {
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setSyncMessage("");
    setActionError("");
    const res = await sendRequest<unknown>("/api/google/disconnect", {
      method: "POST",
      defaultError: "連携の解除に失敗しました",
    });
    busyRef.current = false;
    setBusy(false);
    if (!res.ok) setActionError(res.error);
    reload();
  }

  if (result === null) {
    return <p className="text-sm">読み込み中…</p>;
  }

  // 表示のたびに、ブラウザで現在時刻から求める（祝日のタブと同じ）
  const today = getTodayInTokyo(new Date());

  return (
    <div className="text-sm">
      {!result.ok ? (
        <p className="mb-2 text-red-500">{result.error}</p>
      ) : (
        <StatusPanel
          status={result.status}
          today={today}
          busy={busy}
          onSync={handleSync}
          onDisconnect={handleDisconnect}
        />
      )}
      {syncMessage && <p className="mb-2">{syncMessage}</p>}
      {actionError && <p className="mb-2 text-red-500">{actionError}</p>}
      {/* JSX で文を行に分けると、行の間に空白が入るので、文字列として1つに書く */}
      <p>
        {
          "区分が個人のプロジェクトの、期日のある未完了のタスクを、Google カレンダーの「task-manager」に終日の予定として書きます。タスクを保存すると自動で反映します"
        }
      </p>
    </div>
  );
}

// 連携は Google の画面へ移るので、fetch ではなく、ふつうのリンクにする
function ConnectLink({ label }: { label: string }) {
  return (
    <a
      href="/api/google/connect"
      className="inline-block rounded border px-2 py-1"
    >
      {label}
    </a>
  );
}

function StatusPanel({
  status,
  today,
  busy,
  onSync,
  onDisconnect,
}: {
  status: GoogleStatusData;
  today: string;
  busy: boolean;
  onSync: () => void;
  onDisconnect: () => void;
}) {
  const kind = googleStatusKind(status);
  const fmt = (dateTime: string | null) =>
    dateTime === null ? "—" : formatDateTimeJa(dateTime, today);

  return (
    <div className="mb-2">
      {kind === "not_connected" && (
        <>
          <p className="mb-2">Google カレンダーと連携していません</p>
          <ConnectLink label="Google と連携" />
        </>
      )}

      {kind === "expired" && (
        <>
          <p className="mb-2 text-red-500">
            {`Google との連携が切れました（${fmt(status.invalidAt)}）。再連携してください`}
          </p>
          <ConnectLink label="再連携" />
        </>
      )}

      {kind === "connected" && (
        <>
          <p>{`連携しています（${fmt(status.connectedAt)}）`}</p>
          {status.connectedAt !== null && (
            <p className="mb-2 text-gray-500">
              {`テストの設定のため、連携から7日で切れます（目安：${fmt(estimateGoogleExpiry(status.connectedAt))} ごろ）`}
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              className="rounded border px-2 py-1 disabled:opacity-50"
              onClick={onSync}
            >
              {busy ? "処理中…" : "今すぐ同期"}
            </button>
            <button
              type="button"
              disabled={busy}
              className="rounded border px-2 py-1 disabled:opacity-50"
              onClick={onDisconnect}
            >
              連携を解除
            </button>
          </div>
        </>
      )}

      <p className="mt-2">
        {status.lastSyncAt === null
          ? "まだ同期していません"
          : `最後の同期：${fmt(status.lastSyncAt)}`}
      </p>
      {/* 切れたときは、上の文と同じ内容なので重ねて出さない */}
      {status.lastSyncError !== null && kind !== "expired" && (
        <p className="text-red-500">{status.lastSyncError}</p>
      )}
    </div>
  );
}
