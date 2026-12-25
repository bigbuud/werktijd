import { findBridges } from "@/lib/bridge";
import { useYearEntries } from "@/lib/data";

const fmt = new Intl.DateTimeFormat("nl-BE", { weekday: "short", day: "numeric", month: "short" });
const day = (iso: string) => fmt.format(new Date(`${iso}T00:00:00`));

/** Tips om met weinig verlof lang vrij te zijn, voor de komende twaalf maanden. */
export function BridgePlanner({ userId }: { userId: string }) {
  const today = new Date();
  const thisYear = useYearEntries(userId, today.getFullYear());
  const nextYear = useYearEntries(userId, today.getFullYear() + 1);
  if (!thisYear.data || !nextYear.data) return null;
  const bridges = findBridges(today, [...thisYear.data, ...nextYear.data]);
  if (!bridges.length) return null;

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Brugdagenplanner</h2>
      <p className="text-sm text-muted-foreground">
        Met 1 of 2 dagen verlof of recup lang vrij, in de komende twaalf maanden.
      </p>
      <ul className="divide-y overflow-hidden rounded-3xl border-2 bg-card">
        {bridges.map((b) => (
          <li key={b.from} className="flex items-center gap-4 px-4 py-3">
            <span className="w-14 shrink-0 text-center">
              <span className="block font-display text-3xl font-semibold tabular-nums">{b.length}</span>
              <span className="block text-xs text-muted-foreground">dagen vrij</span>
            </span>
            <span className="text-sm">
              <span className="block font-semibold">Neem {b.take.map(day).join(" en ")}</span>
              <span className="block text-muted-foreground">
                Vrij van {day(b.from)} tot en met {day(b.to)} · {b.holidays.join(", ")}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
