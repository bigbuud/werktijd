import { toMinutes } from "@/lib/calc";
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
  if (action === "in") time_in = now;
  else if (action === "uit") time_out = now;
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
