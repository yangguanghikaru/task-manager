"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { isActiveNav, NAV_LINKS } from "@/lib/nav";

// 描く間隔（毎秒30回まで）。画面の更新の時刻は少し揺れるので、1ミリ秒だけ早くても描く
// （そうしないと、毎秒60回の画面で1回飛ばして毎秒20回になることがある）
const FRAME_MS = 1000 / 30 - 1;

/**
 * 上のバーの下の線。選択中の項目の真下だけが、弦のように波打つ（docs/screens.md の「共通」）。
 * 画面を移ると、波が新しい項目の下へ動き、着いたあと揺れが収まる。選択中の項目がなければ、まっすぐな線にする。
 * 飾りなので、読み上げには出さない。usePathname を使うので、Header で <Suspense> に囲む
 */
export default function NavWave() {
  const pathname = usePathname();
  const activeHref =
    NAV_LINKS.find(({ href }) => isActiveNav(pathname, href))?.href ?? null;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // 波の中心の x。画面を移っても前の位置から動かすために、ref で残す。波がないときは null
  const centerRef = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const g = canvas?.getContext("2d");
    const nav = canvas?.closest("header")?.querySelector("nav");
    if (!canvas || !g || !nav) return;

    const styles = getComputedStyle(canvas);
    const accent = styles.getPropertyValue("--accent");
    const foreground = styles.getPropertyValue("--foreground");
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const desktop = matchMedia("(min-width: 768px)");
    const movedAt = performance.now();
    let frameId = 0;
    let lastDrawnAt = -Infinity;

    // 選択中の項目の中心の x。aria-current でなく href で探すのは、NavLinks が fallback のままでも見つかるため
    function findTarget(): number | null {
      const link = nav!.querySelector(`a[href="${activeHref}"]`);
      if (link === null) return null;
      const rect = link.getBoundingClientRect();
      return rect.left + rect.width / 2 - canvas!.getBoundingClientRect().left;
    }

    function draw(now: number) {
      const still = reducedMotion.matches;
      const target = findTarget();
      const previous = centerRef.current;
      const cx =
        target === null || previous === null || still
          ? target
          : previous + (target - previous) * 0.16;
      centerRef.current = cx;

      // 画面の細かさ（devicePixelRatio）に合わせて、線がぼやけないようにする
      const w = canvas!.clientWidth;
      const h = canvas!.clientHeight;
      const ratio = window.devicePixelRatio;
      canvas!.width = Math.round(w * ratio); // 幅を入れ直すと、前の絵も消える
      canvas!.height = Math.round(h * ratio);
      g!.scale(ratio, ratio);

      const wide = desktop.matches ? 78 : 46;
      const amp = still ? 9 : 9 + 8 * Math.exp(-(now - movedAt) / 500);
      const t = still ? 0 : now / 1000;
      for (let k = 5; k >= 0; k--) {
        g!.beginPath();
        // x < w + 2：幅が奇数のときも、右の端まで線を引く
        for (let x = 0; x < w + 2; x += 2) {
          let y = h / 2;
          if (cx !== null) {
            const u = (x - cx) / wide;
            const e = Math.exp(-u * u * (1 + k * 0.1));
            y +=
              e * amp * (1 - k * 0.3) * Math.sin(u * 7.5 + t * 1.6 + k * 0.12);
          }
          if (x === 0) g!.moveTo(x, y);
          else g!.lineTo(x, y);
        }
        g!.strokeStyle = k === 0 ? accent : foreground;
        g!.globalAlpha = k === 0 ? 1 : 0.42 - k * 0.055;
        g!.lineWidth = k === 0 ? 1.8 : 1;
        g!.stroke();
      }
    }

    // requestAnimationFrame は、タブが隠れている間はブラウザーが呼ばない（そのあいだは描かない）
    function tick(now: number) {
      if (now - lastDrawnAt >= FRAME_MS) {
        lastDrawnAt = now;
        draw(now);
      }
      frameId = requestAnimationFrame(tick);
    }

    // 波がないとき（まっすぐな線）と、動きを減らす設定のときは、1回だけ描いて止める
    function start() {
      cancelAnimationFrame(frameId);
      if (activeHref === null || reducedMotion.matches) draw(performance.now());
      else frameId = requestAnimationFrame(tick);
    }

    // 画面の幅と、ナビゲーションの幅（書体を読み込んだあとに変わることがある）が変わったら描き直す。
    // 監視を始めた直後にも1回呼ばれるので、初めの1回もここから始まる
    const observer = new ResizeObserver(start);
    observer.observe(canvas);
    observer.observe(nav);
    reducedMotion.addEventListener("change", start);

    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
      reducedMotion.removeEventListener("change", start);
    };
  }, [activeHref]);

  return (
    <canvas ref={canvasRef} aria-hidden="true" className="block h-10 w-full" />
  );
}
