"use client";

import Form from "next/form";
import { parseSearchQuery } from "@/lib/search";

// ヘッダーの検索ボックス。入力して Enter で S4（/search?q=…）へ移る（docs/screens.md の「共通」）。
// next/form の <Form> は、action が文字列なら GET のフォームとして、入力を URL の検索パラメーターにして
// 画面を移る（ページを読み直さない）。検索語がない（空・空白だけ）ときは、送らずに止める
export default function SearchBox() {
  return (
    <Form
      action="/search"
      onSubmit={(event) => {
        const q = new FormData(event.currentTarget).get("q");
        if (typeof q !== "string" || parseSearchQuery(q).length === 0) {
          event.preventDefault();
        }
      }}
    >
      <input
        type="search"
        name="q"
        placeholder="検索"
        aria-label="検索"
        className="rounded border px-2 py-1 text-sm"
      />
    </Form>
  );
}
