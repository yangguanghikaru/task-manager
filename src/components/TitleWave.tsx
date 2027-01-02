"use client";

import { useEffect, useRef } from "react";
import { drawWaveLines } from "./wave-lines";

// 描く間隔（毎秒30回まで）。1ミリ秒だけ早くても描く理由は NavWave と同じ
const FRAME_MS = 1000 / 30 - 1;

/**
 * タスク詳細の見出しの下の線。右寄りの1か所だけが、いつもゆっくり波打つ（docs/screens.md の S3）。
 * 飾りなので、読み上げには出さない。描く式は NavWave と同じ（wave-lines.ts）
 */
export default function TitleWave() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;

    const styles = getComputedStyle(canvas);
    const accent = styles.getPropertyValue("--accent");
    const foreground = styles.getPropertyValue("--foreground");
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const desktop = matchMedia("(min-width: 768px)");
    let frameId = 0;
    let lastDrawnAt = -Infinity;

    function draw(now: number) {
      // 画面の細かさ（devicePixelRatio）に合わせて、線がぼやけないようにする
      const width = canvas!.clientWidth;
      const height = canvas!.clientHeight;
      const ratio = window.devicePixelRatio;
      canvas!.width = Math.round(width * ratio); // 幅を入れ直すと、前の絵も消える
      canvas!.height = Math.round(height * ratio);
      g!.scale(ratio, ratio);

      drawWaveLines(g!, {
        width,
        height,
        cx: width - (desktop.matches ? 110 : 60),
        wide: desktop.matches ? 74 : 40,
        amp: 13,
        // 動きを減らす設定のときは、時刻を 0.63 に固定して、止まった波にする
        t: reducedMotion.matches ? 0.63 : (now / 1000) * 0.7,
        accent,
        foreground,
      });
    }

    // requestAnimationFrame は、タブが隠れている間はブラウザーが呼ばない（そのあいだは描かない）
    function tick(now: number) {
      if (now - lastDrawnAt >= FRAME_MS) {
        lastDrawnAt = now;
        draw(now);
      }
      frameId = requestAnimationFrame(tick);
    }

    // 動きを減らす設定のときは、1回だけ描いて止める
    function start() {
      cancelAnimationFrame(frameId);
      if (reducedMotion.matches) draw(performance.now());
      else frameId = requestAnimationFrame(tick);
    }

    // 幅が変わったら描き直す。監視を始めた直後にも1回呼ばれるので、初めの1回もここから始まる
    const observer = new ResizeObserver(start);
    observer.observe(canvas);
    reducedMotion.addEventListener("change", start);

    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
      reducedMotion.removeEventListener("change", start);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="block h-[46px] w-full"
    />
  );
}
