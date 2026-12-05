import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

// Markdown の本文を表示する（対応記録など。S3 のほか、S4 でも使う予定）。
// 安全のため、次の初期設定を変えない（ADR-003）：
// - 本文の中の HTML は実行せず、文字として表示する（rehype-raw は使わない。skipHtml も変えない）
// - リンクと画像の URL は、http・https・mailto など安全なスキームだけを残す（urlTransform を変えない）
// remark-gfm は、表・チェックリスト・取り消し線を表示するために使う
export default function Markdown({ children }: { children: string }) {
  return (
    <div className="prose max-w-none dark:prose-invert">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{children}</ReactMarkdown>
    </div>
  );
}
