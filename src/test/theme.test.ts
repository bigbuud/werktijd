import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { applyTheme, readTheme, resolveTheme, setTheme, THEME_INIT_SCRIPT, THEME_KEY } from "@/lib/theme";

function systemPrefersDark(dark: boolean) {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query: string) =>
      ({
        matches: dark && query.includes("dark"),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  );
}

describe("thema", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove("dark");
  });
  afterEach(() => vi.restoreAllMocks());

  it("is standaard licht en negeert onzin in de opslag", () => {
    expect(readTheme()).toBe("licht");
    localStorage.setItem(THEME_KEY, "paars");
    expect(readTheme()).toBe("licht");
  });

  it("bewaart de keuze en zet de dark-klasse", () => {
    setTheme("donker");
    expect(localStorage.getItem(THEME_KEY)).toBe("donker");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    setTheme("licht");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("volgt bij 'systeem' de instelling van het toestel", () => {
    systemPrefersDark(true);
    expect(resolveTheme("systeem")).toBe("donker");
    applyTheme("systeem");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    systemPrefersDark(false);
    expect(resolveTheme("systeem")).toBe("licht");
  });

  it("het startscript in <head> doet hetzelfde als applyTheme", () => {
    localStorage.setItem(THEME_KEY, "donker");
    new Function(THEME_INIT_SCRIPT)();
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    document.documentElement.classList.remove("dark");
    localStorage.setItem(THEME_KEY, "systeem");
    systemPrefersDark(true);
    new Function(THEME_INIT_SCRIPT)();
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    document.documentElement.classList.remove("dark");
    localStorage.setItem(THEME_KEY, "licht");
    new Function(THEME_INIT_SCRIPT)();
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });
});
