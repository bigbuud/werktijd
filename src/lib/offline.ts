import { useSyncExternalStore } from "react";

import type { EntryRow } from "@/lib/types";

/**
 * Offline-ondersteuning: laatst geladen gegevens onthouden, wijzigingen bewaren zolang de server
 * onbereikbaar is en ze daarna doorsturen. Alles staat in localStorage van dit toestel.
 */

export interface SaveInput {
  date: string;
  time_in: string | null;
  time_out: string | null;
  type: string;
  comment: string;
  bike: boolean;
}

// ---- opslag ----

function store(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}
function read<T>(key: string): T | null {
  try {
    const v = store()?.getItem(key);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}
function write(key: string, value: unknown) {
  try {
    store()?.setItem(key, JSON.stringify(value));
  } catch {
    /* vol of geblokkeerd: dan werkt het gewoon zonder offline-kopie */
  }
}

export const cacheGet = <T>(key: string): T | null => read<T>(`wt:c:${key}`);
export const cacheSet = (key: string, value: unknown) => write(`wt:c:${key}`, value);
export const cacheDel = (key: string) => store()?.removeItem(`wt:c:${key}`);

/** Wist de gelezen kopieën (bij uitloggen). Niet-doorgestuurde wijzigingen blijven bewaard. */
export function clearLocalCaches() {
  const s = store();
  if (!s) return;
  for (const k of Object.keys(s)) if (k.startsWith("wt:c:")) s.removeItem(k);
}

// ---- wachtrij (per gebruiker, laatste wijziging per dag wint) ----

const qKey = (uid: string) => `wt:q:${uid}`;
export const readQueue = (uid: string): Record<string, SaveInput> =>
  read<Record<string, SaveInput>>(qKey(uid)) ?? {};

function saveQueue(uid: string, q: Record<string, SaveInput>) {
  if (Object.keys(q).length === 0) store()?.removeItem(qKey(uid));
  else write(qKey(uid), q);
  setState({ pending: Object.keys(q).length });
}

export function enqueue(uid: string, input: SaveInput) {
  saveQueue(uid, { ...readQueue(uid), [input.date]: input });
}

/** Haalt een dag uit de wachtrij, maar enkel als er sindsdien niets aan veranderd is. */
export function dequeueIfSame(uid: string, input: SaveInput) {
  const q = readQueue(uid);
  const cur = q[input.date];
  if (cur && JSON.stringify(cur) === JSON.stringify(input)) {
    delete q[input.date];
    saveQueue(uid, q);
  }
}

export function dequeueDate(uid: string, date: string) {
  const q = readQueue(uid);
  if (q[date]) {
    delete q[date];
    saveQueue(uid, q);
  }
}

const isEmpty = (i: SaveInput) =>
  !i.time_in && !i.time_out && !i.type && !i.bike && !i.comment;

/** Past één wijziging toe op een lijst dagen (een lege dag betekent: verwijderd). */
export function applyInput(list: EntryRow[], input: SaveInput): EntryRow[] {
  const rest = list.filter((e) => e.date !== input.date);
  if (isEmpty(input)) return rest;
  return [...rest, { ...input }].sort((a, b) => a.date.localeCompare(b.date));
}

export function mergeQueue(list: EntryRow[], uid: string, year: number): EntryRow[] {
  let out = list;
  for (const item of Object.values(readQueue(uid))) {
    if (item.date.startsWith(`${year}-`)) out = applyInput(out, item);
  }
  return out;
}

// ---- verbindingsstatus ----

interface OfflineState {
  offline: boolean;
  pending: number;
}
let state: OfflineState = { offline: false, pending: 0 };
const SERVER_STATE: OfflineState = { offline: false, pending: 0 };
const subs = new Set<() => void>();

function setState(p: Partial<OfflineState>) {
  const next = { ...state, ...p };
  if (next.offline === state.offline && next.pending === state.pending) return;
  state = next;
  subs.forEach((f) => f());
}

export const getOfflineState = () => state;
export const markReachable = (ok: boolean) => setState({ offline: !ok });
export const refreshPending = (uid: string) =>
  setState({ pending: Object.keys(readQueue(uid)).length });

export function useOfflineState(): OfflineState {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => void subs.delete(cb);
    },
    () => state,
    () => SERVER_STATE,
  );
}

// ---- verbinding testen ----

/** Geeft een fout als de server te lang niet antwoordt (bv. NAS uit): dan werken we offline verder. */
/**
 * Is dit een echte bevestiging van de app ({ ok: true })? Een foutpagina van een tussenserver (Cloudflare,
 * proxy) komt soms als gewoon antwoord binnen (een Response-object met status 200) en is dat niet.
 */
export function isConfirmed(r: unknown): boolean {
  return (
    typeof r === "object" &&
    r !== null &&
    !(typeof Response !== "undefined" && r instanceof Response) &&
    (r as { ok?: unknown }).ok === true
  );
}

export function withTimeout<T>(run: () => Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new TypeError("Geen antwoord van de server")), ms);
    run().then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

/**
 * Bereikt de browser de app echt, én kan de app met zijn database praten? /healthz doet een
 * `select 1`, nooit uit de cache (?ping gaat altijd langs het netwerk). Een statisch bestand was
 * niet genoeg: als alleen de database wegviel, antwoordde de app nog en bleef de offline-modus uit.
 */
export async function serverReachable(): Promise<boolean> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(`/healthz?ping=${Date.now()}`, {
      cache: "no-store",
      signal: ctrl.signal,
    });
    if (!res.ok) return false;
    // Een foutpagina van een tussenserver (Cloudflare) kan als 200 binnenkomen: eis onze eigen bevestiging.
    return isConfirmed(await res.json());
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
}

/** Is deze fout een verbindingsprobleem (en geen "ongeldige invoer" van de server)? */
export async function looksOffline(e: unknown): Promise<boolean> {
  if (e instanceof TypeError) return true;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  return !(await serverReachable());
}

// ---- doorsturen ----

let flushing = false;

/**
 * Stuurt de wachtrij door zodra de server bereikbaar is.
 * Geeft terug hoeveel wijzigingen verstuurd zijn, hoeveel de server weigerde en of de verbinding terug is.
 */
export async function syncNow(
  uid: string,
  send: (i: SaveInput) => Promise<unknown>,
): Promise<{ sent: number; dropped: number; recovered: boolean; loginNeeded: boolean } | null> {
  if (flushing) return null;
  const q = readQueue(uid);
  const dates = Object.keys(q).sort();
  if (dates.length === 0 && !state.offline) return null;
  flushing = true;
  try {
    const wasOffline = state.offline;
    if (!(await serverReachable())) {
      markReachable(false);
      return null;
    }
    markReachable(true);
    let sent = 0;
    let dropped = 0;
    let loginNeeded = false;
    for (const d of dates) {
      const item = q[d]!;
      try {
        await withTimeout(() => send(item), 10000);
        dequeueIfSame(uid, item);
        sent++;
      } catch (e) {
        if (await looksOffline(e)) {
          markReachable(false);
          break;
        }
        const msg = e instanceof Error ? e.message : "";
        if (/Niet ingelogd|2FA-code/.test(msg)) {
          loginNeeded = true; // eerst opnieuw inloggen, de wachtrij blijft bewaard
          break;
        }
        dequeueIfSame(uid, item); // de server weigert deze dag echt: niet eindeloos blijven proberen
        dropped++;
      }
    }
    return { sent, dropped, recovered: wasOffline, loginNeeded };
  } finally {
    flushing = false;
    refreshPending(uid);
  }
}
