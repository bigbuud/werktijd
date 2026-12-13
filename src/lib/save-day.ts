import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { dayLabel } from "@/lib/dates";
import {
  applyInput,
  dequeueDate,
  enqueue,
  isConfirmed,
  looksOffline,
  markReachable,
  withTimeout,
  type SaveInput,
} from "@/lib/offline";
import type { EntryRow } from "@/lib/types";
import { saveEntryFn } from "@/server/api.functions";

export type SaveResult = "saved" | "queued" | "failed";

/**
 * Bewaart één dag. Lukt dat niet door een verbindingsprobleem, dan blijft de wijziging op dit toestel
 * bewaard ("queued") en wordt ze later vanzelf doorgestuurd. Een echte weigering van de server geeft "failed".
 */
export async function saveDay(
  qc: QueryClient,
  userId: string,
  input: SaveInput,
): Promise<SaveResult> {
  const year = Number(input.date.slice(0, 4));
  const key = ["entries", userId, year];
  try {
    const r = await withTimeout(() => saveEntryFn({ data: input }), 10000);
    // Alleen een echte bevestiging van de app telt: een foutpagina van een tussenserver is geen "opgeslagen".
    if (!isConfirmed(r)) throw new TypeError("Geen bevestiging van de server");
    markReachable(true);
    dequeueDate(userId, input.date); // een oudere, nog wachtende versie van deze dag is nu achterhaald
  } catch (err) {
    if (await looksOffline(err)) {
      // Server onbereikbaar: bewaar op dit toestel, het wordt later vanzelf doorgestuurd.
      markReachable(false);
      enqueue(userId, input);
      qc.setQueryData<EntryRow[]>(key, (old) => applyInput(old ?? [], input));
      return "queued";
    }
    toast.error(
      `Bewaren mislukt voor ${dayLabel(input.date)}: ${err instanceof Error ? err.message : "onbekende fout"}`,
    );
    return "failed";
  }
  qc.setQueryData<EntryRow[]>(key, (old) => (old ? applyInput(old, input) : old));
  void qc.invalidateQueries({ queryKey: key });
  return "saved";
}
