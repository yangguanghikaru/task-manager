import { describe, expect, it } from "vitest";
import { isActiveNav } from "@/lib/nav";

describe("isActiveNav", () => {
  it.each([
    {
      no: 1,
      note: "今日は / だけ",
      pathname: "/",
      href: "/",
      expected: true,
    },
    {
      no: 2,
      note: "ほかの画面で今日は強調しない",
      pathname: "/tasks",
      href: "/",
      expected: false,
    },
    {
      no: 3,
      note: "タスク一覧",
      pathname: "/tasks",
      href: "/tasks",
      expected: true,
    },
    {
      no: 4,
      note: "タスク詳細でもタスク一覧を強調",
      pathname: "/tasks/22",
      href: "/tasks",
      expected: true,
    },
    {
      no: 5,
      note: "名前が前だけ同じ道は別",
      pathname: "/tasksx",
      href: "/tasks",
      expected: false,
    },
    {
      no: 6,
      note: "検索結果ではどれも強調しない",
      pathname: "/search",
      href: "/tasks",
      expected: false,
    },
    {
      no: 7,
      note: "設定",
      pathname: "/settings",
      href: "/settings",
      expected: true,
    },
  ])("#$no $note", ({ pathname, href, expected }) => {
    expect(isActiveNav(pathname, href)).toBe(expected);
  });
});
