import { LUNCH_MINUTES, toMinutes } from "@/lib/calc";
import type { SaveInput } from "@/lib/offline";
import type { EntryRow } from "@/lib/types";

/** Waar staat de dag: nog niet ingeprikt, bezig, of klaar (in én uit ingevuld). */
export type PrikPhase = "in" | "uit" | "klaar";

type Times = Pick<EntryRow, "time_in" | "time_out">;

const hm = (t: string | null | undefined) => (t ? t.slice(0, 5) : "");

export function phaseOf(e: Times | undefined): PrikPhase {
  if (!hm(e?.time_in)) return "in";
  if (!hm(e?.time_out)) return "uit";
  return "klaar";
}

/** Vroeger dan dit uur begint de werktijd niet: wie eerder inprikt, telt pas vanaf dit uur. */
export const EARLIEST_START = "07:00";

/** Het in-uur dat telt als je op `now` inprikt (nooit vroeger dan EARLIEST_START). */
export function countedStart(now: string): string {
  const n = toMinutes(now);
  const e = toMinutes(EARLIEST_START);
  return n !== null && e !== null && n < e ? EARLIEST_START : now;
}

export type PrikAction = "in" | "uit" | "undo";

/**
 * Maakt de te bewaren dag na een prik. Type, opmerking en fiets van de dag blijven ongemoeid,
 * zodat prikken nooit iets overschrijft dat al ingevuld was.
 */
export function applyPrik(
  date: string,
  existing: EntryRow | undefined,
  action: PrikAction,
  now: string,
): SaveInput {
  let time_in = hm(existing?.time_in) || null;
  let time_out = hm(existing?.time_out) || null;
  if (action === "in") time_in = countedStart(now);
  else if (action === "uit") {
    // Nooit een uit-uur vóór het in-uur (bv. uitprikken voor 07:00 nadat het in-uur op 07:00 gezet werd).
    const tin = toMinutes(time_in);
    const tout = toMinutes(now);
    time_out = tin !== null && tout !== null && tout < tin ? time_in : now;
  }
  else if (time_out) time_out = null;
  else time_in = null;
  return {
    date,
    time_in,
    time_out,
    type: existing?.type ?? "",
    comment: existing?.comment ?? "",
    bike: existing?.bike ?? false,
  };
}

/** Minuten tussen het in-uur en nu, of null als er geen (geldig) in-uur is. */
export function minutesSince(timeIn: string | null | undefined, now: string): number | null {
  const a = toMinutes(hm(timeIn) || null);
  const b = toMinutes(now);
  if (a === null || b === null || b < a) return null;
  return b - a;
}

/** Vanaf dit uur is de middagpauze er al af: wie tussen 12 en 14 uur naar huis gaat, krijgt ze niet in mindering. */
export const LUNCH_FROM = "14:00";

/**
 * Hoelang je al bezig bent, zoals je dag zal tellen: vanaf 14:00 is de middagpauze (30 min) er al af.
 * Nooit negatief.
 */
export function runningMinutes(timeIn: string | null | undefined, now: string): number | null {
  const m = minutesSince(timeIn, now);
  if (m === null) return null;
  const n = toMinutes(now);
  const l = toMinutes(LUNCH_FROM);
  return n !== null && l !== null && n >= l ? Math.max(0, m - LUNCH_MINUTES) : m;
}
