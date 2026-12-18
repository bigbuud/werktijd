import { beforeEach, describe, expect, it } from "vitest";

import {
  initStartRedirect,
  readStartPage,
  resetStartRedirect,
  setStartPage,
  START_KEY,
  takeStartRedirect,
} from "@/lib/start-page";

describe("startpagina", () => {
  beforeEach(() => {
    localStorage.clear();
    initStartRedirect("/dagen");
  });

  it("is standaard Prikken en negeert onzin in de opslag", () => {
    expect(readStartPage()).toBe("prikken");
    localStorage.setItem(START_KEY, "instellingen");
    expect(readStartPage()).toBe("prikken");
  });

  it("bewaart de keuze", () => {
    setStartPage("dagen");
    expect(localStorage.getItem(START_KEY)).toBe("dagen");
    expect(readStartPage()).toBe("dagen");
  });

  it("stuurt bij het openen op / eenmalig door naar Dagen", () => {
    setStartPage("dagen");
    initStartRedirect("/");
    expect(takeStartRedirect()).toBe("dagen");
    // Daarna klikt iemand zelf op Prikken: dan blijft het daar.
    expect(takeStartRedirect()).toBeNull();
  });

  it("stuurt ook door na inloggen (app geopend op het inlogscherm)", () => {
    setStartPage("dagen");
    initStartRedirect("/login");
    expect(takeStartRedirect()).toBe("dagen");
  });

  it("stuurt niet door als de app op een andere pagina geopend werd", () => {
    setStartPage("dagen");
    initStartRedirect("/dagen");
    expect(takeStartRedirect()).toBeNull();
    initStartRedirect("/instellingen");
    expect(takeStartRedirect()).toBeNull();
  });

  it("stuurt niet door als Prikken de startpagina is", () => {
    initStartRedirect("/");
    expect(takeStartRedirect()).toBeNull();
  });

  it("na uitloggen telt de volgende keer inloggen weer als openen", () => {
    setStartPage("dagen");
    initStartRedirect("/dagen");
    resetStartRedirect();
    expect(takeStartRedirect()).toBe("dagen");
  });
});
