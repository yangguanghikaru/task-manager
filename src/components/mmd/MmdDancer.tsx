"use client";

import { useEffect, useState } from "react";
import MmdCanvas, { type MmdStatus } from "./MmdCanvas";
import { loadMmdData, type MmdData } from "./mmd-store";

/**
 * 今日の画面で、設定（S6 の「MMD」）で選んだモデルをずっと踊らせる。
 * この端末で「表示する」にしていなければ、何も出さない。失敗しても、タスクの表示には影響しない
 */
export default function MmdDancer() {
  const [data, setData] = useState<MmdData | null>(null);
  const [paused, setPaused] = useState(false);
  const [status, setStatus] = useState<MmdStatus>({ kind: "loading" });

  useEffect(() => {
    // 読めないとき（プライベートブラウズなど）は、出さないだけにする
    let ignore = false;
    loadMmdData().then(
      (loaded) => {
        if (!ignore) setData(loaded);
      },
      () => {},
    );
    // ほかの画面へ移ると、Next.js はこの画面を消さずに隠し、戻ったときに effect をもう一度動かす。
    // 前のデータを残すと、モデルを2回読み込むので、隠れるときに消しておく
    return () => {
      ignore = true;
      setData(null);
    };
  }, []);

  if (!data?.settings.enabled || !data.model || !data.motion) return null;

  return (
    <>
      <MmdCanvas data={data} paused={paused} onStatus={setStatus} />
      <div className="fixed right-4 bottom-4 flex items-center gap-3 text-xs text-muted">
        {status.kind === "error" ? (
          <p>MMD を表示できませんでした</p>
        ) : (
          <>
            {data.settings.credit && <p>{data.settings.credit}</p>}
            {status.kind === "ready" && (
              <button
                type="button"
                onClick={() => setPaused(!paused)}
                className="border bg-background px-2 py-1"
              >
                {paused ? "踊る" : "止める"}
              </button>
            )}
          </>
        )}
      </div>
    </>
  );
}
