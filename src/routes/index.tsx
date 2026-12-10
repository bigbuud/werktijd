import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { AppShell, FullPageMessage } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useRequireAal2 } from "@/lib/auth";
import {
  ALL_TYPES,
  fmtDuration,
  fmtMinutes,
  restMinutes,
  summarize,
  weeklyAverageHours,
  workedMinutes,
  type Entry,
} from "@/lib/calc";
import { useProfile, useYearEntries, toSettings } from "@/lib/data";
import { MONTHS, dayLabel, weekdaysOfMonth } from "@/lib/dates";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Dagen — Werktijd" },
      {
        name: "description",
        content: "Houd je uren, verlof, recup en fietsdagen bij.",
      },
    ],
  }),
  component: DagenPage,
});

function DagenPage() {
  const auth = useRequireAal2();
  if (!auth.ready || !auth.session)
    return <FullPageMessage>Laden…</FullPageMessage>;
  return (
    <AppShell userId={auth.session.user.id}>
      <Dagen userId={auth.session.user.id} />
    </AppShell>
  );
}

function Tile({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string | undefined;
}) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      {sub ? (
        <div className="mt-0.5 text-xs text-muted-foreground">{sub}</div>
      ) : null}
    </div>
  );
}

const euro = new Intl.NumberFormat("nl-BE", {
  style: "currency",
  currency: "EUR",
});
const nr = (n: number) =>
  new Intl.NumberFormat("nl-BE", { maximumFractionDigits: 1 }).format(n);

function Dagen({ userId }: { userId: string }) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const profile = useProfile(userId);
  const entries = useYearEntries(userId, year);

  const byDate = useMemo(
    () => new Map((entries.data ?? []).map((e) => [e.date, e])),
    [entries.data],
  );
  const days = useMemo(() => weekdaysOfMonth(year, month), [year, month]);

  if (profile.isLoading || entries.isLoading)
    return <div className="text-sm text-muted-foreground">Laden…</div>;
  if (profile.error || entries.error || !profile.data) {
    return (
      <div className="text-sm text-destructive">
        Gegevens laden mislukt. Probeer te herladen.
      </div>
    );
  }

  const settings = toSettings(profile.data);
  const list: Entry[] = entries.data ?? [];
  const sum = summarize(list, settings);
  const hasRecup = settings.recup_days > 0;
  const avg =
    year === now.getFullYear()
      ? weeklyAverageHours(list, settings.daily_minutes, now)
      : null;

  function step(delta: number) {
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  }

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile
          label="Overuren / tekort"
          value={fmtMinutes(sum.balanceMinutes) || "0:00"}
          sub={
            avg !== null
              ? `Gem. ${nr(avg)} u/week (laatste 4 maanden)`
              : undefined
          }
        />
        <Tile
          label="Verlof over"
          value={`${nr(sum.leaveLeft)} d`}
          sub={`${nr(sum.leaveTaken)} genomen van ${nr(settings.leave_days)}`}
        />
        {hasRecup ? (
          <Tile
            label="Recup over"
            value={`${nr(sum.recupLeft)} d`}
            sub={`${nr(sum.recupTaken)} genomen van ${nr(settings.recup_days)}`}
          />
        ) : (
          <Tile label="Ziektedagen" value={nr(sum.sickDays)} />
        )}
        <Tile
          label="Fietspremie"
          value={euro.format(sum.bikePremium)}
          sub={`${sum.bikeDays} dagen · ${nr(sum.bikeKm)} km`}
        />
      </section>
      {hasRecup ? (
        <p className="-mt-3 text-xs text-muted-foreground">
          Ziektedagen dit jaar: {nr(sum.sickDays)}
        </p>
      ) : null}

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold capitalize">
            {MONTHS[month]} {year}
          </h2>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => step(-1)}>
              ← Vorige
            </Button>
            <Button variant="outline" size="sm" onClick={() => step(1)}>
              Volgende →
            </Button>
          </div>
        </div>
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Datum</th>
                <th className="px-3 py-2">In</th>
                <th className="px-3 py-2">Uit</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2 text-right">Gepresteerd</th>
                <th className="px-3 py-2 text-right">Rest / tekort</th>
                <th className="px-3 py-2">Fiets</th>
                <th className="px-3 py-2">Opmerking</th>
              </tr>
            </thead>
            <tbody>
              {days.map((date) => (
                <DayRow
                  key={`${userId}-${date}`}
                  userId={userId}
                  year={year}
                  date={date}
                  entry={byDate.get(date)}
                  daily={settings.daily_minutes}
                  allowRecup={hasRecup}
                />
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">
          Wijzigingen worden automatisch bewaard. Een volledig lege rij wordt
          weer verwijderd.
        </p>
      </section>
    </div>
  );
}

interface Row {
  tin: string;
  tout: string;
  type: string;
  bike: boolean;
  comment: string;
}

function DayRow({
  userId,
  year,
  date,
  entry,
  daily,
  allowRecup,
}: {
  userId: string;
  year: number;
  date: string;
  entry?:
    | {
        time_in: string | null;
        time_out: string | null;
        type: string;
        bike: boolean;
        comment: string;
      }
    | undefined;
  daily: number;
  allowRecup: boolean;
}) {
  const qc = useQueryClient();
  const initial: Row = {
    tin: entry?.time_in?.slice(0, 5) ?? "",
    tout: entry?.time_out?.slice(0, 5) ?? "",
    type: entry?.type ?? "",
    bike: entry?.bike ?? false,
    comment: entry?.comment ?? "",
  };
  const [row, setRow] = useState<Row>(initial);
  const saved = useRef(JSON.stringify(initial));

  const draft: Entry = {
    date,
    time_in: row.tin || null,
    time_out: row.tout || null,
    type: row.type,
    bike: row.bike,
  };
  const worked = workedMinutes(draft, daily);
  const rest = restMinutes(draft, daily);
  const types = allowRecup
    ? ALL_TYPES
    : ALL_TYPES.filter((t) => !t.startsWith("recup"));
  // Een bestaand recup-type blijft zichtbaar, ook als iemand zijn werkritme later wijzigt.
  const options =
    row.type && !types.includes(row.type) ? [...types, row.type] : types;

  async function save(next: Row) {
    const key = JSON.stringify(next);
    if (key === saved.current) return;
    const empty =
      !next.tin && !next.tout && !next.type && !next.bike && !next.comment;
    const res = empty
      ? await supabase
          .from("entries")
          .delete()
          .eq("user_id", userId)
          .eq("date", date)
      : await supabase.from("entries").upsert(
          {
            user_id: userId,
            date,
            time_in: next.tin || null,
            time_out: next.tout || null,
            type: next.type,
            bike: next.bike,
            comment: next.comment,
          },
          { onConflict: "user_id,date" },
        );
    if (res.error) {
      toast.error(
        `Bewaren mislukt voor ${dayLabel(date)}: ${res.error.message}`,
      );
      return;
    }
    saved.current = key;
    void qc.invalidateQueries({ queryKey: ["entries", userId, year] });
  }

  function change(patch: Partial<Row>, saveNow: boolean) {
    const next = { ...row, ...patch };
    setRow(next);
    if (saveNow) void save(next);
  }

  const field = "h-8 rounded-md border border-input bg-background px-2 text-sm";
  return (
    <tr className="border-t">
      <td className="whitespace-nowrap px-3 py-1.5 font-medium">
        {dayLabel(date)}
      </td>
      <td className="px-3 py-1.5">
        <input
          type="time"
          className={field}
          value={row.tin}
          onChange={(e) => change({ tin: e.target.value }, false)}
          onBlur={() => void save(row)}
        />
      </td>
      <td className="px-3 py-1.5">
        <input
          type="time"
          className={field}
          value={row.tout}
          onChange={(e) => change({ tout: e.target.value }, false)}
          onBlur={() => void save(row)}
        />
      </td>
      <td className="px-3 py-1.5">
        <select
          className={`${field} max-w-[15rem]`}
          value={row.type}
          onChange={(e) => change({ type: e.target.value }, true)}
        >
          {options.map((t) => (
            <option key={t} value={t}>
              {t || "—"}
            </option>
          ))}
        </select>
      </td>
      <td className="px-3 py-1.5 text-right tabular-nums">
        {fmtDuration(worked)}
      </td>
      <td
        className={`px-3 py-1.5 text-right tabular-nums ${
          rest === null || rest === 0
            ? ""
            : rest > 0
              ? "text-green-600"
              : "text-red-600"
        }`}
      >
        {fmtMinutes(rest)}
      </td>
      <td className="px-3 py-1.5">
        <input
          type="checkbox"
          className="h-4 w-4"
          aria-label={`Met de fiets op ${dayLabel(date)}`}
          checked={row.bike}
          onChange={(e) => change({ bike: e.target.checked }, true)}
        />
      </td>
      <td className="px-3 py-1.5">
        <input
          type="text"
          className={`${field} w-full min-w-[10rem]`}
          value={row.comment}
          onChange={(e) => change({ comment: e.target.value }, false)}
          onBlur={() => void save(row)}
        />
      </td>
    </tr>
  );
}
