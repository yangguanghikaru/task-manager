"use client";

import { useEffect, useRef } from "react";
import type { MmdStage } from "./mmd-stage";
import type { MmdData } from "./mmd-store";

export type MmdStatus =
  | { kind: "loading" }
  | { kind: "ready"; cameraReady: boolean; moods: string[] }
  | { kind: "error" };

/**
 * 保存したモデルを、画面いっぱいの背景で踊らせる（docs/screens.md の S1・S6）。
 * 背景の波の線より前、文字より後ろに描く。飾りなので、読み上げに出さず、押す操作も受けない。
 * 3D の部品は大きいので、この部品を出したときに初めて読み込む
 */
export default function MmdCanvas({
  data: { settings, model, motion, camera, face },
  paused,
  onStatus,
}: {
  data: MmdData;
  paused: boolean;
  onStatus: (status: MmdStatus) => void; // useState の更新の関数を渡す（毎回変わる関数は渡さない）
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<MmdStage | null>(null);
  const { modelPath, zoom, place, useCamera, mood, opacity } = settings;
  // 読み込みが終わった時点の値を使うために、いつも最新の値を入れておく
  const latestRef = useRef({ zoom, place, useCamera, mood, paused });

  useEffect(() => {
    latestRef.current = { zoom, place, useCamera, mood, paused };
    stageRef.current?.setView({ zoom, place, useCamera, mood });
    stageRef.current?.setPaused(paused);
  }, [zoom, place, useCamera, mood, paused]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !model || !motion) return;
    const controller = new AbortController();
    const { signal } = controller;

    async function start(files: { model: File; motion: File }) {
      onStatus({ kind: "loading" });
      try {
        const { createMmdStage } = await import("./mmd-stage");
        signal.throwIfAborted();
        const stage = await createMmdStage(canvas!, {
          ...files,
          modelPath,
          camera,
          face,
          view: latestRef.current,
          signal,
        });
        stageRef.current = stage;
        stage.setView(latestRef.current);
        stage.setPaused(latestRef.current.paused);
        onStatus({
          kind: "ready",
          cameraReady: stage.cameraReady,
          moods: stage.moods,
        });
      } catch (error) {
        if (signal.aborted) return; // 読み込みの途中で画面を移った
        console.error(error);
        onStatus({ kind: "error" });
      }
    }
    start({ model, motion });

    return () => {
      controller.abort();
      stageRef.current?.dispose();
      stageRef.current = null;
    };
  }, [model, modelPath, motion, camera, face, onStatus]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 h-full w-full"
      style={{ opacity }}
    />
  );
}
