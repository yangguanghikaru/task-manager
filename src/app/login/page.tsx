import { Suspense } from "react";

// 失敗の種類（src/lib/auth-login.ts の LoginError）ごとの文。知らない値なら何も出さない
const ERROR_MESSAGES = new Map([
  ["denied", "ログインをやめました"],
  ["forbidden", "このアカウントでは使えません"],
  ["error", "ログインに失敗しました。もう一度試してください"],
]);

async function LoginErrorMessage({
  searchParams,
}: Pick<PageProps<"/login">, "searchParams">) {
  const { error } = await searchParams;
  const message =
    typeof error === "string" ? ERROR_MESSAGES.get(error) : undefined;
  return message && <p className="mb-4 text-red-500">{message}</p>;
}

// 公開版のログインの画面（ADR-029）。searchParams を読むところだけを <Suspense> で囲む（囲まないと build が失敗する）
export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="p-4 md:p-8">
      <h1 className="mb-4 text-2xl font-bold">ログイン</h1>
      <Suspense>
        <LoginErrorMessage searchParams={searchParams} />
      </Suspense>
      {/* next/link は、押す前にリンク先を読みに行くことがある。/api/auth/login が呼ばれないように、ふつうのリンクにする */}
      <a
        href="/api/auth/login"
        className="block rounded bg-blue-600 px-4 py-3 text-center text-white md:inline-block"
      >
        Google でログイン
      </a>
    </main>
  );
}
