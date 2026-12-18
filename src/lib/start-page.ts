/**
 * Welke pagina je ziet bij het openen van de app: Prikken of Dagen. Per toestel bewaard (localStorage),
 * net als het thema: je gsm opent bv. op Prikken en de pc op Dagen.
 */
export type StartPage = "prikken" | "dagen";

export const START_KEY = "wt:start";
export const DEFAULT_START: StartPage = "prikken";

export const START_LABELS: Record<StartPage, string> = {
  prikken: "Prikken",
  dagen: "Dagen",
};

const isStart = (v: unknown): v is StartPage => v === "prikken" || v === "dagen";

export function readStartPage(): StartPage {
  try {
    const v = window.localStorage.getItem(START_KEY);
    return isStart(v) ? v : DEFAULT_START;
  } catch {
    return DEFAULT_START;
  }
}

export function setStartPage(start: StartPage) {
  try {
    window.localStorage.setItem(START_KEY, start);
  } catch {
    /* opslag geblokkeerd: dan blijft het bij Prikken */
  }
}

/**
 * De startpagina geldt alleen bij het openen van de app (of na inloggen), niet als je zelf in de balk op
 * "Prikken" klikt. Daarom wordt maar één keer per paginalading doorgestuurd, en alleen als de app op "/"
 * (of op het inlogscherm) geopend werd: wie rechtstreeks op een andere pagina binnenkomt, blijft daar.
 */
let pending = false;

/** Wordt eenmalig aangeroepen bij het opstarten, met de pagina waarop de app geopend werd. */
export function initStartRedirect(launchPath: string) {
  pending = launchPath === "/" || launchPath === "/login" || launchPath === "/mfa";
}

/** Eenmalig: geeft "dagen" als er nu naar Dagen doorgestuurd moet worden, anders null. */
export function takeStartRedirect(): StartPage | null {
  if (!pending) return null;
  pending = false;
  return readStartPage() === "dagen" ? "dagen" : null;
}

/** Na uitloggen telt de volgende keer inloggen weer als "app openen". */
export function resetStartRedirect() {
  pending = true;
}
