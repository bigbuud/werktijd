import { isoDate } from "./dates";
import { holidaysOf } from "./holidays";
import type { EntryRow } from "./types";

/** Dagen die al vrij zijn als je ze zelf zo invulde (of via een deeltijdse regel). */
const ALREADY_FREE = new Set(["verlof", "recup", "deeltijdswerken"]);

export interface Bridge {
  from: string;
  to: string;
  /** Aantal kalenderdagen na elkaar vrij. */
  length: number;
  /** Werkdagen waarvoor je nog verlof of recup moet nemen. */
  take: string[];
  /** Namen van de feestdagen in deze reeks. */
  holidays: string[];
}

/**
 * De beste plekken in de komende twaalf maanden om met 1 of 2 dagen lang vrij te zijn.
 * Voorstellen overlappen elkaar niet en staan op datum.
 */
export function findBridges(today: Date, rows: readonly EntryRow[], max = 6): Bridge[] {
  const own = new Map(rows.map((r) => [r.date, r.type ?? ""]));
  const y = today.getFullYear();
  const names = new Map([y - 1, y, y + 1, y + 2].flatMap((year) => [...holidaysOf(year)]));

  const days = Array.from({ length: 396 }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i - 15);
    const date = isoDate(d);
    const weekend = d.getDay() === 0 || d.getDay() === 6;
    const type = own.get(date);
    // Wat je zelf invulde wint van de vooraf ingevulde feestdag.
    const holiday = type ? type === "feestdag" : names.has(date);
    return {
      date,
      free: weekend || holiday || ALREADY_FREE.has(type ?? ""),
      holiday: !weekend && holiday ? (names.get(date) ?? "Feestdag") : null,
      future: i > 15 && i <= 380,
    };
  });

  const work = days.flatMap((d, i) => (d.free ? [] : [i]));
  const found: Bridge[] = [];
  for (const n of [1, 2]) {
    for (let w = 0; w + n <= work.length; w++) {
      const take = work.slice(w, w + n);
      // De gekozen dagen moeten samen met vrije dagen één reeks vormen.
      const start = w > 0 ? work[w - 1]! + 1 : 0;
      const end = w + n < work.length ? work[w + n]! - 1 : days.length - 1;
      let gap = false;
      for (let i = take[0]!; i <= take[n - 1]!; i++)
        if (!days[i]!.free && !take.includes(i)) gap = true;
      if (gap || !take.every((i) => days[i]!.future)) continue;
      const block = days.slice(start, end + 1);
      const holidays = [...new Set(block.flatMap((d) => (d.holiday ? [d.holiday] : [])))];
      if (!holidays.length || block.length < n + 3) continue;
      found.push({
        from: block[0]!.date,
        to: block[block.length - 1]!.date,
        length: block.length,
        take: take.map((i) => days[i]!.date),
        holidays,
      });
    }
  }

  // Eerst de meeste vrije dagen per opgenomen dag, dan de langste, dan de vroegste.
  found.sort(
    (a, b) =>
      b.length / b.take.length - a.length / a.take.length ||
      b.length - a.length ||
      a.from.localeCompare(b.from),
  );
  const chosen: Bridge[] = [];
  for (const b of found) {
    if (chosen.length >= max) break;
    if (chosen.every((c) => b.to < c.from || b.from > c.to)) chosen.push(b);
  }
  return chosen.sort((a, b) => a.from.localeCompare(b.from));
}
