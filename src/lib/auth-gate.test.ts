import { describe, expect, it } from "vitest";
import { decideAccess } from "@/lib/auth-gate";

const LOGGED_OUT = { loginRequired: true, loggedIn: false };
const LOGGED_IN = { loginRequired: true, loggedIn: true };
const NO_LOGIN = { loginRequired: false, loggedIn: false };

describe("decideAccess", () => {
  it.each(["/", "/tasks/1", "/settings"])(
    "G1 ログインしていない画面は /login へ：%s",
    (path) => {
      expect(decideAccess(path, LOGGED_OUT)).toBe("login");
    },
  );

  it.each(["/api/tasks", "/api/attachments/1", "/api/google/callback"])(
    "G2 ログインしていない API は 401：%s",
    (path) => {
      expect(decideAccess(path, LOGGED_OUT)).toBe("unauthorized");
    },
  );

  it.each(["/login", "/api/auth/login", "/api/auth/callback"])(
    "G3 ログインの途中で使う道は通す：%s",
    (path) => {
      expect(decideAccess(path, LOGGED_OUT)).toBe("pass");
    },
  );

  it.each(["/login/x", "/loginx", "/LOGIN"])(
    "G4 /login と似た道は /login へ：%s",
    (path) => {
      expect(decideAccess(path, LOGGED_OUT)).toBe("login");
    },
  );

  it.each(["/api/auth/callback/x", "/api/auth"])(
    "G5 ログインの API と似た道は 401：%s",
    (path) => {
      expect(decideAccess(path, LOGGED_OUT)).toBe("unauthorized");
    },
  );

  it.each(["/", "/api/tasks"])("G6 ログインしていれば通す：%s", (path) => {
    expect(decideAccess(path, LOGGED_IN)).toBe("pass");
  });

  it.each(["/", "/api/tasks"])("G7 ログインなしの設定なら通す：%s", (path) => {
    expect(decideAccess(path, NO_LOGIN)).toBe("pass");
  });
});
