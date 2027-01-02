"use client";

import Form from "next/form";
import { usePathname, useSearchParams } from "next/navigation";
import { parseSearchQuery, searchBoxValue } from "@/lib/search";

// ヘッダーの検索ボックス。入力して Enter で S4（/search?q=…）へ移る（docs/screens.md の「共通」）。
// next/form の <Form> は、action が文字列なら GET のフォームとして、入力を URL の検索パラメーターにして
// 画面を移る（ページを読み直さない）。検索語がない（空・空白だけ）ときは、送らずに止める
// S4 を開いているときは、今の q を入力欄に入れておく。値は URL から求め、state には写さない（ADR-019）。
// defaultValue は最初の描画でしか効かないので、値を key にして、q が変わったら入力欄を作り直す
// スマホで text-base（16px）にするのは、iPhone の Safari が、16px より小さい入力欄を押すと画面を拡大するため
// useSearchParams と usePathname を使うので、Header で <Suspense> に囲む（fallback の入力欄と見た目をそろえる）
export default function SearchBox() {
  const value = searchBoxValue(usePathname(), useSearchParams().get("q"));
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
        key={value}
        type="search"
        name="q"
        defaultValue={value}
        placeholder="検索"
        aria-label="検索"
        className="w-full border bg-field px-2 py-1 text-base text-foreground md:w-48 md:text-sm"
      />
    </Form>
  );
}
