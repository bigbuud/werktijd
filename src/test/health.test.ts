import { afterEach, describe, expect, it, vi } from "vitest";

import { serverReachable } from "@/lib/offline";

vi.mock("@/server/db.server", () => ({ db: vi.fn() }));

import { checkHealth } from "@/server/health.server";

describe("checkHealth", () => {
  it("geeft 200 als de database antwoordt", async () => {
    await expect(checkHealth(async () => [{ "?column?": 1 }])).resolves.toEqual(
      { ok: true, status: 200 },
    );
  });

  it("geeft 503 als de database een fout geeft", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(
      checkHealth(async () => {
        throw new Error("ECONNREFUSED");
      }),
    ).resolves.toEqual({ ok: false, status: 503 });
  });

  it("geeft 503 als de database niet op tijd antwoordt", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const nooitKlaar = () => new Promise<never>(() => {});
    await expect(checkHealth(nooitKlaar, 20)).resolves.toEqual({
      ok: false,
      status: 503,
    });
  });
});

describe("serverReachable", () => {
  afterEach(() => vi.unstubAllGlobals());

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    });

  it("is bereikbaar bij 200 {ok:true} op /healthz", async () => {
    const f = vi.fn(async () => json({ ok: true }));
    vi.stubGlobal("fetch", f);
    await expect(serverReachable()).resolves.toBe(true);
    expect(String((f.mock.calls[0] as unknown[])[0])).toMatch(
      /^\/healthz\?ping=/,
    );
  });

  it("is niet bereikbaar als de database weg is (503)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ ok: false }, 503)),
    );
    await expect(serverReachable()).resolves.toBe(false);
  });

  it("is niet bereikbaar bij een 200-foutpagina van een tussenserver", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () => new Response("<html>Bad gateway</html>", { status: 200 }),
      ),
    );
    await expect(serverReachable()).resolves.toBe(false);
  });

  it("is niet bereikbaar bij een netwerkfout", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    await expect(serverReachable()).resolves.toBe(false);
  });
});
