import { afterEach, describe, expect, it, vi } from "vitest";
import { googleFetch } from "@/lib/sheets/google-sheets-client";

const sheetsUrl = "https://sheets.googleapis.com/v4/spreadsheets/sheet-id-1234567890abcd/values/x";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("googleFetch transport", () => {
  it("does not retry an ambiguous append failure", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", async () => {
      calls += 1;
      return new Response("server error", { status: 500 });
    });
    await expect(googleFetch("tok-append", `${sheetsUrl}:append?valueInputOption=RAW`, { method: "POST", body: JSON.stringify({ values: [["x"]] }) })).rejects.toMatchObject({ status: 500 });
    expect(calls).toBe(1);
  });

  it("retries a GET after Google answers 502", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", async () => {
      calls += 1;
      if (calls === 1) return new Response("bad gateway", { status: 502 });
      return Response.json({ values: [["ok"]] });
    });

    await expect(googleFetch("tok-502", sheetsUrl)).resolves.toEqual({ values: [["ok"]] });
    expect(calls).toBe(2);
  });

  it("retries a GET after the network drops", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", async () => {
      calls += 1;
      if (calls === 1) throw new TypeError("fetch failed");
      return Response.json({ values: [["ok"]] });
    });

    await expect(googleFetch("tok-net", sheetsUrl)).resolves.toEqual({ values: [["ok"]] });
    expect(calls).toBe(2);
  });

  it("sends an abort signal so a hung Google call cannot wait forever", async () => {
    let signal: AbortSignal | undefined;
    vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
      signal = init?.signal ?? undefined;
      return Response.json({});
    });

    await googleFetch("tok-signal", sheetsUrl);
    expect(signal).toBeInstanceOf(AbortSignal);
  });

  it("gives a sheet read 60 seconds before aborting", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    vi.stubGlobal("fetch", async () => Response.json({}));

    await googleFetch("tok-timeout", sheetsUrl);
    expect(timeout).toHaveBeenCalledWith(60_000);
  });

  it("does not retry a sheet read that already hit the timeout", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", async () => {
      calls += 1;
      const error = new Error("The operation was aborted due to timeout");
      error.name = "TimeoutError";
      throw error;
    });

    await expect(googleFetch("tok-timedout", sheetsUrl)).rejects.toMatchObject({ status: 502 });
    expect(calls).toBe(1);
  });

  it("refuses a URL that is not a Google API host", async () => {
    const fetchMock = vi.fn(async () => Response.json({}));
    vi.stubGlobal("fetch", fetchMock);

    await expect(googleFetch("tok-host", "https://evil.example/steal")).rejects.toMatchObject({ status: 400 });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
