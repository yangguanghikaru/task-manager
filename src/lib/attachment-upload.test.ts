import { describe, expect, it } from "vitest";
import { uploadAttachments } from "@/lib/attachment-upload";
import type { RequestResult } from "@/lib/request";

type TestFile = { name: string; size: number };
type Result = RequestResult<string[]>;

const MB = 1024 * 1024;
const file = (name: string, size = 100): TestFile => ({ name, size });
const success = (name: string): Result => ({
  ok: true,
  status: 201,
  data: [name],
});

// 送った順（sent）と、足した順（added）を記録しながら実行する。
// responses にないファイルは成功にし、追加した添付の代わりに、ファイル名を返す
async function run(files: TestFile[], responses: Record<string, Result> = {}) {
  const sent: string[] = [];
  const added: string[][] = [];
  const outcome = await uploadAttachments(files, {
    send: async ({ name }) => {
      sent.push(name);
      return responses[name] ?? success(name);
    },
    onAdded: (attachments) => added.push(attachments),
    onProgress: () => {},
  });
  return { sent, added, outcome };
}

describe("uploadAttachments", () => {
  it("U1 全部送れる：選んだ順に1つずつ送り、1つ送れるたびに足す", async () => {
    expect(await run([file("a"), file("b"), file("c")])).toEqual({
      sent: ["a", "b", "c"],
      added: [["a"], ["b"], ["c"]],
      outcome: { recordGone: false, errors: [] },
    });
  });

  it("U2 途中の1つが 400：残りも送り、API の文に名前を重ねない", async () => {
    const error = "b：PDF・PNG・JPEG・GIF・WebP だけ添付できます";
    expect(
      await run([file("a"), file("b"), file("c")], {
        b: { ok: false, status: 400, error },
      }),
    ).toEqual({
      sent: ["a", "b", "c"],
      added: [["a"], ["c"]],
      outcome: { recordGone: false, errors: [error] },
    });
  });

  it("U3 途中でつながらない：残りも送り、エラーに名前をつける", async () => {
    expect(
      await run([file("a"), file("b"), file("c")], {
        b: { ok: false, status: null, error: "添付に失敗しました" },
      }),
    ).toEqual({
      sent: ["a", "b", "c"],
      added: [["a"], ["c"]],
      outcome: { recordGone: false, errors: ["b：添付に失敗しました"] },
    });
  });

  it("U4 4MB の境目：1バイト超えたら送らず、ちょうどなら送る", async () => {
    expect(await run([file("a", 4 * MB + 1), file("b", 4 * MB)])).toEqual({
      sent: ["b"],
      added: [["b"]],
      outcome: { recordGone: false, errors: ["a：1ファイル4MBまでです"] },
    });
  });

  it("U5 記録がもうない（404）：残りを送らない", async () => {
    const { sent, added, outcome } = await run(
      [file("a"), file("b"), file("c")],
      { b: { ok: false, status: 404, error: "記録がありません" } },
    );
    expect(sent).toEqual(["a", "b"]);
    expect(added).toEqual([["a"]]);
    expect(outcome.recordGone).toBe(true);
  });

  it("U6 11ファイル：1つも送らない", async () => {
    const files = Array.from({ length: 11 }, (_, i) => file(`f${i}`));
    expect(await run(files)).toEqual({
      sent: [],
      added: [],
      outcome: {
        recordGone: false,
        errors: ["一度に添付できるのは10ファイルまでです"],
      },
    });
  });

  it("U7 前の返事が来るまで、次を送り始めない", async () => {
    const sent: string[] = [];
    let replyToA: (result: Result) => void = () => {};
    const done = uploadAttachments([file("a"), file("b")], {
      send: ({ name }) => {
        sent.push(name);
        if (name !== "a") return Promise.resolve(success(name));
        return new Promise<Result>((resolve) => {
          replyToA = resolve;
        });
      },
      onAdded: () => {},
      onProgress: () => {},
    });

    // 待っている処理を全部進めても、a の返事がなければ b は送られない
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(sent).toEqual(["a"]);

    replyToA(success("a"));
    await done;
    expect(sent).toEqual(["a", "b"]);
  });
});
