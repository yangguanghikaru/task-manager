import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

// Markdown の本文を表示する（対応記録など。S3 のほか、S4 でも使う予定）。
// 安全のため、次の初期設定を変えない（ADR-003）：
// - 本文の中の HTML は実行せず、文字として表示する（rehype-raw は使わない。skipHtml も変えない）
// - リンクと画像の URL は、http・https・mailto など安全なスキームだけを残す（urlTransform を変えない）
// remark-gfm は、表・チェックリスト・取り消し線を表示するために使う
// size="sm" は、狭い場所（S2 の詳細パネルの抜粋）で文字を小さくするときに使う。省略すると通常の大きさ。
// prose-sm は大きさと余白だけを持ち、色やリストの記号は prose が持つので、prose は外さない
export default function Markdown({
  children,
  size,
}: {
  children: string;
  size?: "sm";
}) {
  const className =
    size === "sm"
      ? "prose prose-sm max-w-none dark:prose-invert"
      : "prose max-w-none dark:prose-invert";
  return (
    <div className={className}>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{children}</ReactMarkdown>
    </div>
  );
}
