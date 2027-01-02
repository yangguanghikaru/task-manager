"use client";

import { useEffect, useRef } from "react";

const LINE_COUNT = 26;
const FRAME_MS = 100; // 毎秒10回まで

/**
 * 全画面の背景の、ごく薄い波の線（docs/screens.md の「共通」）。layout.tsx に1つだけ置く。
 * 画面に固定し、中身の後ろ（-z-10）に描く。飾りなので、読み上げに出さず、押す操作も受けない
 */
export default function BackgroundWaves() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;

    const color = getComputedStyle(canvas).getPropertyValue("--foreground");
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

    function draw(t: number) {
      const w = canvas!.clientWidth;
      const h = canvas!.clientHeight;
      // 画面の細かさ（devicePixelRatio）に合わせて、線がぼやけないようにする。
      // 大きい canvas なので、大きさを入れ直すのは変わったときだけにする
      const ratio = window.devicePixelRatio;
      const pixelWidth = Math.round(w * ratio);
      const pixelHeight = Math.round(h * ratio);
      if (canvas!.width !== pixelWidth) canvas!.width = pixelWidth;
      if (canvas!.height !== pixelHeight) canvas!.height = pixelHeight;
      g!.setTransform(ratio, 0, 0, ratio, 0, 0);
      g!.clearRect(0, 0, w, h);

      g!.strokeStyle = color;
      g!.lineWidth = 1;
      for (let k = 0; k < LINE_COUNT; k++) {
        g!.globalAlpha = 0.022 + 0.03 * (k / LINE_COUNT);
        g!.beginPath();
        for (let x = 0; x <= w + 12; x += 12) {
          const q = x / w;
          const y =
            h * (0.34 + 0.026 * k) +
            Math.sin(q * 4.2 + k * 0.13 + t * 0.05) * (90 - k * 2) +
            Math.sin(q * 9 - k * 0.21 + t * 0.07) * 26;
          if (x === 0) g!.moveTo(x, y);
          else g!.lineTo(x, y);
        }
        g!.stroke();
      }
    }

    // 間隔が長いので、requestAnimationFrame でなくタイマーを使う（描かない回の呼び出しを減らすため）。
    // タイマーはタブが隠れていても動くので、document.hidden を見て描かない
    const timer = setInterval(() => {
      if (!document.hidden && !reducedMotion.matches) {
        draw(performance.now() / 1000);
      }
    }, FRAME_MS);

    // 動かすときは、大きさが変わっても次の回（0.1秒以内）に描き直される。
    // 動きを減らす設定のときは、ここで描く（監視を始めた直後にも1回呼ばれるので、初めの1回もここ）
    const observer = new ResizeObserver(() => {
      if (reducedMotion.matches) draw(0);
    });
    observer.observe(canvas);

    return () => {
      clearInterval(timer);
      observer.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 h-full w-full"
    />
  );
}
