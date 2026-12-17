import { useSyncExternalStore } from "react";

/**
 * Lichte of donkere weergave. De keuze hoort bij het toestel (localStorage), niet bij het account:
 * een telefoon in de auto mag donker zijn terwijl de pc op kantoor licht blijft.
 * "systeem" volgt de instelling van het toestel zelf.
 */
export type Theme = "licht" | "donker" | "systeem";

export const THEME_KEY = "wt:thema";
export const DEFAULT_THEME: Theme = "licht";

export const THEME_LABELS: Record<Theme, string> = {
  licht: "Licht",
  donker: "Donker",
  systeem: "Automatisch",
};

const isTheme = (v: unknown): v is Theme => v === "licht" || v === "donker" || v === "systeem";

export function readTheme(): Theme {
  try {
    const v = window.localStorage.getItem(THEME_KEY);
    return isTheme(v) ? v : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

const prefersDark = () => {
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {
    return false;
  }
};

export function resolveTheme(theme: Theme): "licht" | "donker" {
  if (theme === "systeem") return prefersDark() ? "donker" : "licht";
  return theme;
}

/** Zet of haalt de `dark`-klasse op <html>; de kleuren zelf staan in styles.css. */
export function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", resolveTheme(theme) === "donker");
}

// ---- kleine store, zodat elk onderdeel (instellingen, meldingen) meteen meebeweegt ----

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export function setTheme(theme: Theme) {
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* opslag geblokkeerd: de keuze geldt dan alleen tot de pagina herlaadt */
  }
  applyTheme(theme);
  notify();
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  // Bij "automatisch" meeverhuizen wanneer het toestel zelf wisselt (bv. bij zonsondergang).
  let mq: MediaQueryList | undefined;
  const onSystem = () => {
    if (readTheme() === "systeem") {
      applyTheme("systeem");
      onChange();
    }
  };
  try {
    mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", onSystem);
  } catch {
    /* geen matchMedia: dan blijft het bij de keuze zelf */
  }
  // Een ander tabblad wijzigt de keuze.
  const onStorage = (e: StorageEvent) => {
    if (e.key === THEME_KEY) {
      applyTheme(readTheme());
      onChange();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    mq?.removeEventListener("change", onSystem);
    window.removeEventListener("storage", onStorage);
  };
}

/** `theme` is de keuze van de gebruiker, `resolved` wat er nu echt getoond wordt. */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, readTheme, () => DEFAULT_THEME);
  const resolved = useSyncExternalStore(
    subscribe,
    () => resolveTheme(readTheme()),
    () => "licht" as const,
  );
  return { theme, resolved, setTheme };
}

/**
 * Draait in <head>, vóór de eerste tekening, zodat een donkere pagina niet eerst even oplicht.
 * Moet dezelfde logica hebben als applyTheme/resolveTheme hierboven.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem(${JSON.stringify(THEME_KEY)});var d=t==="donker"||(t==="systeem"&&window.matchMedia("(prefers-color-scheme: dark)").matches);if(d)document.documentElement.classList.add("dark")}catch(e){}})();`;
