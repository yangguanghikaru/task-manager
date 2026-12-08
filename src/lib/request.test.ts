import { afterEach, describe, expect, it, vi } from "vitest";
import { sendRequest } from "@/lib/request";

const DEFAULT_ERROR = "保存に失敗しました";

// fetch を差し替える。返事は Node に組み込みの Response で作る
function stubFetch(response: Response) {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const json = (value: unknown, status: number) =>
  new Response(JSON.stringify(value), { status });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("sendRequest", () => {
  it("R1 POST の成功。送る中身", async () => {
    const fetchMock = stubFetch(json({ id: 1 }, 201));

    const result = await sendRequest<{ id: number }>("/api/tasks", {
      method: "POST",
      body: { title: "サンプル" },
      defaultError: DEFAULT_ERROR,
    });

    expect(result).toEqual({ ok: true, status: 201, data: { id: 1 } });
    expect(fetchMock).toHaveBeenCalledWith("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "サンプル" }),
    });
  });

  it("R2 PATCH の成功", async () => {
    stubFetch(json({ id: 2 }, 200));

    const result = await sendRequest<{ id: number }>("/api/tasks/2", {
      method: "PATCH",
      body: { status: "FINISHED" },
      defaultError: DEFAULT_ERROR,
    });

    expect(result).toEqual({ ok: true, status: 200, data: { id: 2 } });
  });

  it("R3 DELETE の成功（返事なし）", async () => {
    const fetchMock = stubFetch(new Response(null, { status: 204 }));

    const result = await sendRequest("/api/records/3", {
      method: "DELETE",
      defaultError: DEFAULT_ERROR,
    });

    expect(result).toEqual({ ok: true, status: 204, data: null });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/records/3");
    expect(init).toEqual({ method: "DELETE" });
    expect(init).not.toHaveProperty("body");
    expect(init).not.toHaveProperty("headers");
  });

  it("R4 API のエラー文を使う", async () => {
    stubFetch(json({ error: "x" }, 400));

    const result = await sendRequest("/api/tasks", {
      method: "POST",
      body: {},
      defaultError: DEFAULT_ERROR,
    });

    expect(result).toEqual({ ok: false, status: 400, error: "x" });
  });

  it("R5 404 も status で分かる", async () => {
    stubFetch(json({ error: "y" }, 404));

    const result = await sendRequest("/api/records/5", {
      method: "PATCH",
      body: { body: "本文" },
      defaultError: DEFAULT_ERROR,
    });

    expect(result).toEqual({ ok: false, status: 404, error: "y" });
  });

  it("R6 エラー文がない", async () => {
    stubFetch(json({}, 500));

    const result = await sendRequest("/api/tasks", {
      method: "POST",
      body: {},
      defaultError: DEFAULT_ERROR,
    });

    expect(result).toEqual({ ok: false, status: 500, error: DEFAULT_ERROR });
  });

  it("R7 返事が JSON でない", async () => {
    stubFetch(new Response("Internal Server Error", { status: 500 }));

    const result = await sendRequest("/api/tasks", {
      method: "POST",
      body: {},
      defaultError: DEFAULT_ERROR,
    });

    expect(result).toEqual({ ok: false, status: 500, error: DEFAULT_ERROR });
  });

  it("R8 つながらない", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new TypeError("fetch failed")),
    );

    const result = await sendRequest("/api/tasks", {
      method: "POST",
      body: {},
      defaultError: DEFAULT_ERROR,
    });

    expect(result).toEqual({ ok: false, status: null, error: DEFAULT_ERROR });
  });

  it("R9 FormData はそのまま送り、Content-Type をつけない", async () => {
    const fetchMock = stubFetch(json([{ id: 1 }], 201));
    const formData = new FormData();
    formData.append("files", new File(["sample"], "check.png"));

    const result = await sendRequest<{ id: number }[]>(
      "/api/records/1/attachments",
      { method: "POST", body: formData, defaultError: DEFAULT_ERROR },
    );

    expect(result).toEqual({ ok: true, status: 201, data: [{ id: 1 }] });
    const [, init] = fetchMock.mock.calls[0];
    expect(init).toEqual({ method: "POST", body: formData });
    // 中身を比べるのではなく、渡したものそのものか（JSON にしていないか）を確かめる
    expect(init.body).toBe(formData);
    expect(init).not.toHaveProperty("headers");
  });
});
