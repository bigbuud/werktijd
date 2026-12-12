import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

// De service worker is gewone JS in /public; hier draaien we hem met nagebootste browser-onderdelen.
type FetchHandler = (e: { request: Request; respondWith: (p: Promise<Response>) => void }) => void;

function laadSw(netwerk: (req: Request) => Promise<Response>, opslag: Map<string, Response>) {
  let handler: FetchHandler | undefined;
  const key = (r: Request | string) => (typeof r === "string" ? r : new URL(r.url).pathname);
  const cache = {
    match: async (r: Request | string) => opslag.get(key(r))?.clone(),
    put: async (r: Request | string, res: Response) => void opslag.set(key(r), res),
  };
  const self = {
    addEventListener: (t: string, f: FetchHandler) => {
      if (t === "fetch") handler = f;
    },
    skipWaiting: () => {},
    clients: { claim: async () => {} },
    location: new URL("https://werktijd.example"),
  };
  const fn = new Function(
    "self",
    "caches",
    "fetch",
    "Response",
    "setTimeout",
    readFileSync("public/sw.js", "utf8"),
  );
  fn(self, { open: async () => cache, keys: async () => [], delete: async () => true }, netwerk, Response, setTimeout);
  return (req: Request): Promise<Response> | undefined => {
    let p: Promise<Response> | undefined;
    handler!({ request: req, respondWith: (x) => void (p = x) });
    return p;
  };
}

const pagina = (pad = "/") =>
  Object.defineProperty(new Request(`https://werktijd.example${pad}`), "mode", { value: "navigate" });

describe("service worker", () => {
  let opslag: Map<string, Response>;
  beforeEach(() => {
    opslag = new Map([["/", new Response("<html>bewaarde app</html>")]]);
  });

  it("toont de bewaarde app als Cloudflare of de proxy een 502 teruggeeft (stack gestopt)", async () => {
    for (const status of [502, 503, 504, 521, 522]) {
      const sw = laadSw(async () => new Response("Bad Gateway", { status }), opslag);
      expect(await (await sw(pagina("/instellingen")))!.text()).toContain("bewaarde app");
    }
  });

  it("toont de bewaarde app bij een echte netwerkfout", async () => {
    const sw = laadSw(async () => {
      throw new TypeError("Failed to fetch");
    }, opslag);
    expect(await (await sw(pagina()))!.text()).toContain("bewaarde app");
  });

  it("gebruikt de verse pagina als de server bereikbaar is en bewaart ze", async () => {
    const sw = laadSw(async () => new Response("<html>nieuwe versie</html>"), opslag);
    expect(await (await sw(pagina()))!.text()).toContain("nieuwe versie");
    expect(await opslag.get("/")!.text()).toContain("nieuwe versie");
  });

  it("raakt gegevens (serverfuncties) en de verbindingstest nooit aan", () => {
    const f = vi.fn();
    const sw = laadSw(f, opslag);
    expect(sw(new Request("https://werktijd.example/_serverFn/abc?payload=1"))).toBeUndefined();
    expect(sw(new Request("https://werktijd.example/favicon.svg?ping=1"))).toBeUndefined();
    expect(f).not.toHaveBeenCalled();
  });

  it("bewaart geen pagina's met een token in de adresbalk", async () => {
    const sw = laadSw(async () => new Response("<html>reset</html>"), opslag);
    await sw(pagina("/reset?token=geheim"));
    expect([...opslag.keys()].join(",")).not.toContain("token");
  });
});
