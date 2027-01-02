/**
 * 弦のように波打つ線を、1回分描く（上のバーの NavWave と、タスク詳細の見出しの TitleWave で共通）。
 * 強調の色の線1本と、その後ろの薄い線5本を重ねる。波の中心（cx）から離れるほど、まっすぐになる。
 * canvas の大きさ合わせと、前の絵を消すことは、呼ぶ側で行う
 */
export function drawWaveLines(
  g: CanvasRenderingContext2D,
  {
    width,
    height,
    cx,
    wide,
    amp,
    t,
    accent,
    foreground,
  }: {
    width: number;
    height: number;
    cx: number | null; // 波の中心の x。null なら、波のないまっすぐな線
    wide: number; // 波の広さ
    amp: number; // 波の高さ
    t: number; // 時刻（秒）
    accent: string;
    foreground: string;
  },
) {
  for (let k = 5; k >= 0; k--) {
    g.beginPath();
    // x < width + 2：幅が奇数のときも、右の端まで線を引く
    for (let x = 0; x < width + 2; x += 2) {
      let y = height / 2;
      if (cx !== null) {
        const u = (x - cx) / wide;
        const e = Math.exp(-u * u * (1 + k * 0.1));
        y += e * amp * (1 - k * 0.3) * Math.sin(u * 7.5 + t * 1.6 + k * 0.12);
      }
      if (x === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.strokeStyle = k === 0 ? accent : foreground;
    g.globalAlpha = k === 0 ? 1 : 0.42 - k * 0.055;
    g.lineWidth = k === 0 ? 1.8 : 1;
    g.stroke();
  }
}
