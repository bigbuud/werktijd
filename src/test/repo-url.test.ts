import { describe, expect, it } from "vitest";

import { parseRepoUrl } from "@/lib/repo-url";

describe("parseRepoUrl", () => {
  it("geeft een https-link door", () => {
    expect(parseRepoUrl(" https://github.com/iemand/repo ")).toBe("https://github.com/iemand/repo");
  });
  it("geeft niets bij leeg of niet ingesteld", () => {
    expect(parseRepoUrl(undefined)).toBeNull();
    expect(parseRepoUrl("")).toBeNull();
    expect(parseRepoUrl("   ")).toBeNull();
  });
  it("weigert alles behalve https", () => {
    expect(parseRepoUrl("javascript:alert(1)")).toBeNull();
    expect(parseRepoUrl("http://github.com/iemand/repo")).toBeNull();
    expect(parseRepoUrl("github.com/iemand/repo")).toBeNull();
  });
  it("weigert een link met wachtwoord erin", () => {
    expect(parseRepoUrl("https://gebruiker:geheim@github.com/iemand/repo")).toBeNull();
  });
});
