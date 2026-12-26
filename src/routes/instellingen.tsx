import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { AppShell, FullPageMessage } from "@/components/app-shell";
import { ScheduleRulesSection } from "@/components/schedule-rules-section";
import { KatjesSection } from "@/components/katjes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SESSION_KEY, useRequireAal2 } from "@/lib/auth";
import { toCsv } from "@/lib/calc";
import { useProfile, useYearEntries } from "@/lib/data";
import { readWorkbook, type ImportResult } from "@/lib/excel-import";
import { formatHM, parseHM } from "@/lib/dates";
import { clearLocalCaches, isConfirmed, useOfflineState } from "@/lib/offline";
import { PASSWORD_HINT, passwordProblem } from "@/lib/password";
import { ACCENTS, THEME_LABELS, useAccent, useTheme, type Theme } from "@/lib/theme";
import { readStartPage, setStartPage, START_LABELS, type StartPage } from "@/lib/start-page";
import {
  changePasswordFn,
  deleteOwnAccountFn,
  disableTotpFn,
  exportEntriesFn,
  importEntriesFn,
  startTotpSetupFn,
  updateProfileFn,
  verifyTotpFn,
} from "@/server/api.functions";

export const Route = createFileRoute("/instellingen")({
  head: () => ({
    meta: [
      { title: "Instellingen — Werktijd" },
      {
        name: "description",
        content:
          "Werkritme, verlof, fietsvergoeding en download van je gegevens.",
      },
    ],
  }),
  component: InstellingenPage,
});

function InstellingenPage() {
  const auth = useRequireAal2();
  if (!auth.ready || !auth.user)
    return <FullPageMessage>Laden…</FullPageMessage>;
  return (
    <AppShell user={auth.user}>
      <Instellingen userId={auth.user.id} totpOn={auth.user.totpConfirmed} />
    </AppShell>
  );
}

function Instellingen({
  userId,
  totpOn,
}: {
  userId: string;
  totpOn: boolean;
}) {
  const qc = useQueryClient();
  const profile = useProfile(userId);
  const [name, setName] = useState("");
  const [week, setWeek] = useState<40 | 38>(40);
  const [leave, setLeave] = useState("");
  const [recup, setRecup] = useState("12");
  const [carry, setCarry] = useState("0:00");
  const [km, setKm] = useState("");
  const [rate, setRate] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const p = profile.data;
    if (!p) return;
    setName(p.displayName);
    setWeek(p.dailyMinutes === 456 ? 38 : 40);
    setLeave(String(p.leaveDays));
    setRecup(String(p.recupDays > 0 ? p.recupDays : 12));
    setCarry(formatHM(p.carryOverMinutes));
    setKm(String(p.bikeKmOneWay));
    setRate(String(p.bikeRate));
  }, [profile.data]);

  async function save(e: FormEvent) {
    e.preventDefault();
    const carryMin = parseHM(carry);
    const leaveN = Number(leave.replace(",", "."));
    const recupN = Number(recup.replace(",", "."));
    const kmN = Number(km.replace(",", "."));
    const rateN = Number(rate.replace(",", "."));
    if (carryMin === null)
      return void toast.error("Overdracht moet er zo uitzien: 1:30 of -0:45");
    if ([leaveN, kmN, rateN].some((n) => Number.isNaN(n) || n < 0))
      return void toast.error("Controleer de getallen");
    if (week === 40 && (Number.isNaN(recupN) || recupN < 0 || recupN > 12))
      return void toast.error("Recupdagen: een getal van 0 tot en met 12");
    setBusy(true);
    try {
      // De server zet bij 40u: 8u/dag + je recupdagen (max. 12), bij 38u: 7u36/dag + geen recup.
      await updateProfileFn({
        data: {
          displayName: name,
          weekHours: week,
          leaveDays: leaveN,
          ...(week === 40 ? { recupDays: recupN } : {}),
          carryOverMinutes: carryMin,
          bikeKmOneWay: kmN,
          bikeRate: rateN,
        },
      });
      toast.success("Instellingen bewaard");
      void qc.invalidateQueries({ queryKey: ["profile", userId] });
      void qc.invalidateQueries({ queryKey: SESSION_KEY });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bewaren mislukt");
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    const p = profile.data;
    if (!p) return;
    let data;
    try {
      data = await exportEntriesFn();
    } catch (err) {
      return void toast.error(
        err instanceof Error ? err.message : "Downloaden mislukt",
      );
    }
    // BOM zodat Excel de accenten goed leest; ';' als scheidingsteken voor Belgische instellingen.
    const blob = new Blob(["﻿", toCsv(data, p.dailyMinutes)], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "werktijd-gegevens.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  if (profile.isLoading)
    return <div className="text-sm text-muted-foreground">Laden…</div>;

  return (
    <div className="max-w-xl space-y-8">
      <form onSubmit={save} className="space-y-5">
        <h1 className="text-xl font-semibold tracking-tight">Instellingen</h1>

        <div className="space-y-1.5">
          <Label htmlFor="name">Naam</Label>
          <Input
            id="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="week">Werkritme</Label>
          <select
            id="week"
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={week}
            onChange={(e) => {
              const w = Number(e.target.value) as 40 | 38;
              setWeek(w);
              if (w === 40 && week === 38) setRecup("12");
            }}
          >
            <option value={40}>
              40-urenweek (8u per dag, tot 12 recupdagen)
            </option>
            <option value={38}>38-urenweek (7u36 per dag, geen recup)</option>
          </select>
          <p className="text-xs text-muted-foreground">
            Recup bestaat alleen voor wie een 40-urenweek werkt.
          </p>
        </div>

        {week === 40 ? (
          <div className="space-y-1.5">
            <Label htmlFor="recup">Recupdagen per jaar</Label>
            <Input
              id="recup"
              inputMode="decimal"
              value={recup}
              onChange={(e) => setRecup(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Standaard 12, nooit meer dan 12. Werk je deeltijds, dan heb je
              minder: vul je eigen aantal in, bv. 9,6 bij 4/5.
            </p>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <Label htmlFor="leave">Verlofdagen per jaar</Label>
          <Input
            id="leave"
            inputMode="decimal"
            value={leave}
            onChange={(e) => setLeave(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            Het aantal hangt af van je leeftijd; geef je eigen aantal in.
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="carry">Overdracht vorig jaar (uren:minuten)</Label>
          <Input
            id="carry"
            value={carry}
            onChange={(e) => setCarry(e.target.value)}
            placeholder="0:00"
          />
          <p className="text-xs text-muted-foreground">
            Overuren als 1:30, tekort als -0:45.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="km">Fietsen: km enkele rit</Label>
            <Input
              id="km"
              inputMode="decimal"
              value={km}
              onChange={(e) => setKm(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rate">Vergoeding per km (€)</Label>
            <Input
              id="rate"
              inputMode="decimal"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
            />
          </div>
        </div>

        <Button type="submit" disabled={busy}>
          Bewaren
        </Button>
      </form>

      <ScheduleRulesSection
        userId={userId}
        rules={profile.data?.scheduleRules ?? []}
      />

      <AppearanceSection />
      <StartPageSection />
      <KatjesSection />

      <section className="space-y-2 border-t pt-6">
        <h2 className="text-lg font-semibold">Jaaroverzicht</h2>
        <p className="text-sm text-muted-foreground">
          Hoeveel dagen je per jaar verlof, recup of ziek was, per maand en
          voor alle jaren samen.
        </p>
        <Button asChild variant="outline">
          <Link to="/overzicht">Bekijk het overzicht</Link>
        </Button>
      </section>

      <section className="space-y-2 border-t pt-6">
        <h2 className="text-lg font-semibold">Mijn gegevens</h2>
        <p className="text-sm text-muted-foreground">
          Download al je ingevoerde dagen als CSV (opent in Excel).
        </p>
        <Button variant="outline" onClick={download}>
          Download CSV
        </Button>
      </section>

      <ImportSection userId={userId} />

      <PasswordSection />
      <TwoFactorSection on={totpOn} />
      <OfflineSection />
      <DeleteAccountSection />

      <footer className="border-t pt-6 text-sm text-muted-foreground">
        <a
          href="https://github.com/bigbuud/werktijd"
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold underline underline-offset-4 hover:text-foreground"
        >
          Werktijd op GitHub
        </a>
        <p className="mt-2 text-xs">Weergegevens: Open-Meteo</p>
      </footer>
    </div>
  );
}

const THEME_CHOICES: Theme[] = ["licht", "donker", "systeem"];

/** Licht of donker; geldt meteen en alleen op dit toestel (dus zonder "Bewaren"). */
function AppearanceSection() {
  const { theme, setTheme } = useTheme();
  const { accent, setAccent } = useAccent();
  return (
    <section className="space-y-3 border-t pt-6">
      <h2 className="text-lg font-semibold">Weergave</h2>
      <div role="radiogroup" aria-label="Weergave" className="grid grid-cols-3 gap-2">
        {THEME_CHOICES.map((t) => (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={theme === t}
            onClick={() => setTheme(t)}
            className={`h-10 rounded-full border-2 px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              theme === t
                ? "border-primary bg-primary text-primary-foreground"
                : "border-input bg-background text-foreground hover:bg-secondary"
            }`}
          >
            {THEME_LABELS[t]}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Geldt meteen, alleen op dit toestel. Bij “Automatisch” volgt Werktijd de instelling van je
        telefoon of computer.
      </p>

      <h3 className="pt-1 text-sm font-semibold">Kleur</h3>
      <div role="radiogroup" aria-label="Kleur" className="grid grid-cols-6 gap-1 sm:gap-2">
        {ACCENTS.map((a) => (
          <button
            key={a.id}
            type="button"
            role="radio"
            aria-checked={accent === a.id}
            aria-label={a.label}
            title={a.label}
            onClick={() => setAccent(a.id)}
            className={`flex flex-col items-center gap-1.5 rounded-2xl border-2 px-1 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              accent === a.id ? "border-primary bg-secondary" : "border-transparent hover:bg-secondary"
            }`}
          >
            {/* data-accent: het bolletje toont de kleuren van dat thema, ook als een ander thema actief is. */}
            <span
              data-accent={a.id}
              className="flex h-8 w-full max-w-14 overflow-hidden rounded-full border-2 border-input"
              aria-hidden="true"
            >
              <span className="flex-1 bg-background" />
              <span className="flex-1 bg-primary" />
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

const START_CHOICES: StartPage[] = ["prikken", "dagen"];

/** Welke pagina opent bij het starten van de app; geldt meteen en alleen op dit toestel. */
function StartPageSection() {
  // localStorage bestaat pas in de browser: eerst "prikken" tonen en bij het laden de echte keuze zetten.
  const [start, setStart] = useState<StartPage>("prikken");
  useEffect(() => setStart(readStartPage()), []);
  return (
    <section className="space-y-2 border-t pt-6">
      <h2 className="text-lg font-semibold">Startpagina</h2>
      <div role="radiogroup" aria-label="Startpagina" className="grid grid-cols-2 gap-2">
        {START_CHOICES.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={start === c}
            onClick={() => {
              setStartPage(c);
              setStart(c);
            }}
            className={`h-10 rounded-full border-2 px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              start === c
                ? "border-primary bg-primary text-primary-foreground"
                : "border-input bg-background text-foreground hover:bg-secondary"
            }`}
          >
            {START_LABELS[c]}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Dit scherm opent als je de app start of inlogt. Geldt alleen op dit toestel.
      </p>
    </section>
  );
}

function PasswordSection() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const problem = passwordProblem(next);
      if (problem) {
        toast.error(problem);
        return;
      }
      await changePasswordFn({ data: { current, next } });
      toast.success("Wachtwoord gewijzigd");
      setCurrent("");
      setNext("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Wijzigen mislukt");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 border-t pt-6">
      <h2 className="text-lg font-semibold">Wachtwoord wijzigen</h2>
      <div className="space-y-1.5">
        <Label htmlFor="cur">Huidig wachtwoord</Label>
        <Input
          id="cur"
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          required
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="new">Nieuw wachtwoord</Label>
        <Input
          id="new"
          type="password"
          autoComplete="new-password"
          minLength={12}
          value={next}
          onChange={(e) => setNext(e.target.value)}
          required
        />
        <p className="text-xs text-muted-foreground">{PASSWORD_HINT}</p>
      </div>
      <Button type="submit" variant="outline" disabled={busy}>
        Wijzigen
      </Button>
    </form>
  );
}

/** Kan de app op dit toestel ook openen als de server uit staat? */
function OfflineSection() {
  const [st, setSt] = useState<"laden" | "nee" | "wacht" | "ja">("laden");
  useEffect(() => {
    let alive = true;
    async function check() {
      if (!window.isSecureContext || !("serviceWorker" in navigator)) {
        if (alive) setSt("nee");
        return;
      }
      let cached = false;
      try {
        cached = !!(await caches.match("/"));
      } catch {
        /* geen toegang tot de opslag */
      }
      if (alive) setSt(navigator.serviceWorker.controller && cached ? "ja" : "wacht");
    }
    void check();
    const t = setInterval(() => void check(), 3000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  const text = {
    laden: "Even controleren…",
    ja: "Actief. De app opent ook als de server uit staat. Wat je dan invult wordt bewaard en later doorgestuurd.",
    wacht:
      "Wordt voorbereid. Laat de server aan staan en herlaad deze pagina één keer. Daarna opent de app ook zonder server.",
    nee: "Niet mogelijk op dit adres. Offline openen werkt enkel via https.",
  }[st];
  return (
    <section className="space-y-2 border-t pt-6">
      <h2 className="text-lg font-semibold">Offline gebruik</h2>
      <p className="text-sm text-muted-foreground">{text}</p>
    </section>
  );
}

function TwoFactorSection({ on }: { on: boolean }) {
  const qc = useQueryClient();
  const [setup, setSetup] = useState<{ qr: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [off, setOff] = useState(false);
  const [busy, setBusy] = useState(false);

  async function refresh() {
    await qc.invalidateQueries({ queryKey: SESSION_KEY });
  }

  async function start() {
    setBusy(true);
    try {
      setSetup(await startTotpSetupFn());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Starten mislukt");
    } finally {
      setBusy(false);
    }
  }

  async function confirm(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await verifyTotpFn({ data: { code } });
      toast.success("2FA staat aan");
      setSetup(null);
      setCode("");
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Code onjuist");
      setCode("");
    } finally {
      setBusy(false);
    }
  }

  async function disable(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await disableTotpFn({ data: { password, code } });
      toast.success("2FA staat uit");
      setOff(false);
      setPassword("");
      setCode("");
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Uitzetten mislukt");
      setCode("");
    } finally {
      setBusy(false);
    }
  }

  const codeInput = (
    <div className="space-y-1.5">
      <Label htmlFor="tfcode">Code uit je authenticator-app</Label>
      <Input
        id="tfcode"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        maxLength={6}
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
        required
      />
    </div>
  );

  return (
    <section className="space-y-3 border-t pt-6">
      <h2 className="text-lg font-semibold">
        Tweestapsverificatie (2FA){" "}
        <span className="text-sm font-normal text-muted-foreground">
          · {on ? "aan" : "uit"}
        </span>
      </h2>
      <p className="text-sm text-muted-foreground">
        Optioneel. Met 2FA vraagt de app na je wachtwoord ook een code uit een
        authenticator-app (bv. Google Authenticator, Aegis of Microsoft
        Authenticator). Zo kan niemand met enkel je wachtwoord of een resetlink
        in je gegevens.
      </p>
      {on ? (
        off ? (
          <form onSubmit={disable} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="tfpw">Wachtwoord</Label>
              <Input
                id="tfpw"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            {codeInput}
            <div className="flex gap-2">
              <Button
                type="submit"
                variant="destructive"
                disabled={busy || code.length !== 6}
              >
                2FA uitzetten
              </Button>
              <Button type="button" variant="outline" onClick={() => setOff(false)}>
                Annuleren
              </Button>
            </div>
          </form>
        ) : (
          <Button variant="outline" onClick={() => setOff(true)}>
            2FA uitzetten
          </Button>
        )
      ) : setup ? (
        <form onSubmit={confirm} className="space-y-3">
          <p className="text-sm">
            Scan de QR-code met je authenticator-app en geef de code in.
          </p>
          <img
            src={setup.qr}
            alt="QR-code voor 2FA"
            className="h-44 w-44 rounded bg-white p-2"
          />
          <p className="break-all text-xs text-muted-foreground">
            Lukt scannen niet? Sleutel:{" "}
            <span className="font-mono">{setup.secret}</span>
          </p>
          {codeInput}
          <div className="flex gap-2">
            <Button type="submit" disabled={busy || code.length !== 6}>
              Bevestigen en aanzetten
            </Button>
            <Button type="button" variant="outline" onClick={() => setSetup(null)}>
              Annuleren
            </Button>
          </div>
        </form>
      ) : (
        <Button onClick={start} disabled={busy}>
          2FA aanzetten
        </Button>
      )}
    </section>
  );
}

function DeleteAccountSection() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (
      !window.confirm(
        "Je account en al je gegevens worden definitief verwijderd. Doorgaan?",
      )
    )
      return;
    setBusy(true);
    try {
      await deleteOwnAccountFn({ data: { password } });
      clearLocalCaches();
      qc.clear();
      void navigate({ to: "/login" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Verwijderen mislukt");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 border-t pt-6">
      <h2 className="text-lg font-semibold">Mijn account verwijderen</h2>
      <p className="text-sm text-muted-foreground">
        Verwijdert je account en al je ingevoerde dagen. Download eerst je
        gegevens als je ze wilt bewaren.
      </p>
      <div className="space-y-1.5">
        <Label htmlFor="delpw">Wachtwoord ter bevestiging</Label>
        <Input
          id="delpw"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </div>
      <Button type="submit" variant="destructive" disabled={busy}>
        Account verwijderen
      </Button>
    </form>
  );
}

function ImportSection({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const net = useOfflineState();
  const existing = useYearEntries(userId, 2026);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [fileName, setFileName] = useState("");
  const [overwrite, setOverwrite] = useState(false);
  const [takeProfile, setTakeProfile] = useState(true);
  const [busy, setBusy] = useState(false);

  async function onFile(file: File | undefined) {
    setResult(null);
    if (!file) return;
    setBusy(true);
    try {
      const r = await readWorkbook(file, 2026);
      setFileName(file.name);
      setResult(r);
      if (r.entries.length === 0) toast.error("Geen ingevulde dagen van 2026 gevonden in dit bestand.");
    } catch (err) {
      toast.error(
        err instanceof Error && err.message.startsWith("Geen blad")
          ? err.message
          : "Dit bestand kan ik niet lezen. Kies je Excel-werkboek (.xlsx of .xlsm).",
      );
    } finally {
      setBusy(false);
    }
  }

  const have = new Map((existing.data ?? []).filter((e) => !("auto" in e)).map((e) => [e.date, e]));
  const fresh = result ? result.entries.filter((e) => !have.has(e.date)) : [];
  const taken = result ? result.entries.length - fresh.length : 0;
  const toSend = result ? (overwrite ? result.entries : fresh) : [];
  const hasProfile = !!result && (result.carryOverMinutes !== null || result.bikeKmOneWay !== null);

  async function run() {
    if (!result) return;
    setBusy(true);
    try {
      const r = await importEntriesFn({
        data: {
          entries: toSend,
          overwrite,
          carryOverMinutes: takeProfile ? result.carryOverMinutes : null,
          bikeKmOneWay: takeProfile ? result.bikeKmOneWay : null,
        },
      });
      if (!isConfirmed(r)) throw new Error("Geen bevestiging van de server");
      toast.success(`${(r as { imported: number }).imported} dagen overgenomen uit je Excel.`);
      setResult(null);
      await qc.invalidateQueries({ queryKey: ["entries", userId] });
      await qc.invalidateQueries({ queryKey: ["profile", userId] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Importeren mislukt");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 border-t pt-6">
      <h2 className="text-lg font-semibold">Excel overnemen (2026)</h2>
      <p className="text-sm text-muted-foreground">
        Kies je Excel-werkboek met een blad &quot;2026&quot;. Het bestand wordt in je browser gelezen en
        pas na jouw bevestiging bewaard. Enkel de ingevulde dagen van 2026 worden overgenomen.
      </p>
      <Input
        type="file"
        accept=".xlsx,.xlsm,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel.sheet.macroEnabled.12"
        disabled={busy || net.offline}
        onChange={(e) => {
          void onFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {net.offline ? (
        <p className="text-sm text-muted-foreground">Importeren kan pas als de server bereikbaar is.</p>
      ) : null}

      {result && result.entries.length > 0 ? (
        <div className="space-y-3 rounded-2xl border bg-card p-4 text-sm">
          <p className="font-medium">{fileName}</p>
          <ul className="list-inside list-disc space-y-0.5">
            <li>{result.entries.length} ingevulde dagen gevonden</li>
            <li>{fresh.length} nieuw</li>
            <li>
              {taken} staan al in de app{overwrite ? " (worden overschreven)" : " (blijven ongewijzigd)"}
            </li>
          </ul>
          {result.warnings.length > 0 ? (
            <details className="text-muted-foreground">
              <summary className="cursor-pointer">{result.warnings.length} opmerking(en)</summary>
              <ul className="mt-1 list-inside list-disc">
                {result.warnings.slice(0, 20).map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </details>
          ) : null}
          {taken > 0 ? (
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={overwrite} onChange={(e) => setOverwrite(e.target.checked)} />
              Dagen die al in de app staan overschrijven
            </label>
          ) : null}
          {hasProfile ? (
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={takeProfile}
                onChange={(e) => setTakeProfile(e.target.checked)}
              />
              <span>
                Ook overnemen:
                {result.carryOverMinutes !== null
                  ? ` overdracht vorig jaar (${result.carryOverMinutes < 0 ? "-" : ""}${formatHM(Math.abs(result.carryOverMinutes))})`
                  : ""}
                {result.bikeKmOneWay !== null ? ` · ${result.bikeKmOneWay} km thuis-werk (enkel)` : ""}
              </span>
            </label>
          ) : null}
          <div className="flex gap-2">
            <Button onClick={() => void run()} disabled={busy || net.offline || (toSend.length === 0 && !(hasProfile && takeProfile))}>
              {toSend.length > 0 ? `${toSend.length} dagen importeren` : "Importeren"}
            </Button>
            <Button variant="outline" onClick={() => setResult(null)} disabled={busy}>
              Annuleren
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
