import {
  useEffect,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";

import { Switch } from "@/components/ui/switch";
import { isoDate } from "@/lib/dates";
import { holidaysOf } from "@/lib/holidays";

/** Piepende katjes: een keuze per toestel (localStorage), standaard uit. */
const KEY = "wt:katjes";
const EVENT = "wt:katjes-gewijzigd";

function read(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "aan";
  } catch {
    return false;
  }
}

export function setKatjes(on: boolean) {
  try {
    window.localStorage.setItem(KEY, on ? "aan" : "uit");
  } catch {
    /* opslag geblokkeerd: de keuze wordt niet onthouden */
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export const useKatjes = () =>
  useSyncExternalStore(subscribe, read, () => false);

const CATS = ["pootjes", "scheef", "snoet", "lang", "kijker"];
const WIDTH = "clamp(90px, 18vw, 170px)";

/** Waar het voorhoofd in elke tekening zit (in %), en hoe schuin de kop staat (in graden). */
const HEADS: Record<string, { x: number; y: number; tilt: number }> = {
  pootjes: { x: 49, y: 34, tilt: -3 },
  scheef: { x: 41, y: 43, tilt: -16 },
  snoet: { x: 51, y: 34, tilt: 10 },
  lang: { x: 49, y: 25, tilt: 14 },
  kijker: { x: 45, y: 32, tilt: -18 },
};

export type Extra = "kerstmuts" | "paasei" | "zonnehoed" | "blaadje";

/** Wat de katjes dit seizoen op hun kop dragen. */
export function extraFor(d: Date): Extra | null {
  const month = d.getMonth();
  if (month === 11) return "kerstmuts";
  // Pasen: van twee weken voor paaszondag tot en met paasmaandag.
  const monday = [...holidaysOf(d.getFullYear())].find(([, name]) => name === "Paasmaandag")![0];
  const days = (Date.parse(monday) - Date.parse(isoDate(d))) / 86_400_000;
  if (days >= 0 && days <= 15) return "paasei";
  if (month === 6 || month === 7) return "zonnehoed";
  if (month >= 8 && month <= 10) return "blaadje";
  return null;
}

/** Getekend met de onderkant in het midden van het vlak, zodat die op het voorhoofd rust. */
const DRAWINGS: Record<Extra, ReactNode> = {
  kerstmuts: (
    <>
      <path d="M22 50 C28 22 46 6 62 8 C76 10 84 24 86 40 C74 28 70 32 78 50 Z" fill="#d6303f" />
      <rect x="16" y="46" width="68" height="13" rx="6.5" fill="#fff" stroke="#c9d3df" />
      <circle cx="86" cy="42" r="8" fill="#fff" stroke="#c9d3df" />
    </>
  ),
  paasei: (
    <>
      <path d="M50 8 C66 8 74 34 72 44 C70 56 61 60 50 60 C39 60 30 56 28 44 C26 34 34 8 50 8 Z" fill="#8fd3f4" />
      <path d="M29 36 l7 -6 7 6 7 -6 7 6 7 -6 7 6" fill="none" stroke="#fbe67a" strokeWidth="5" />
      <path d="M31 48 H69" stroke="#f6a8b5" strokeWidth="5" />
    </>
  ),
  zonnehoed: (
    <>
      <ellipse cx="50" cy="51" rx="44" ry="9" fill="#e9c46a" />
      <path d="M28 51 C28 24 72 24 72 51 Z" fill="#f4d58d" />
      <path d="M29 43 C40 47 60 47 71 43 L72 50 C60 54 40 54 28 50 Z" fill="#e8607a" />
    </>
  ),
  blaadje: (
    <>
      <path d="M50 58 C20 52 14 30 20 18 C32 24 40 20 50 6 C60 20 68 24 80 18 C86 30 80 52 50 58 Z" fill="#e8823a" />
      <path d="M50 62 V22 M50 40 L34 30 M50 40 L66 30" fill="none" stroke="#9c4a1a" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
};

/**
 * Plekken rond het scherm. `box` zet het katje tegen een rand of in een hoek, `turn` draait het zo dat
 * de onderkant van de tekening naar die rand wijst. `at` is een willekeurige positie (in %) langs de rand.
 */
const SPOTS: { box: (at: number) => CSSProperties; turn: number }[] = [
  { box: (at) => ({ bottom: 0, left: `${at}%` }), turn: 0 },
  { box: (at) => ({ top: 0, left: `${at}%` }), turn: 180 },
  { box: (at) => ({ left: 0, top: `${at}%` }), turn: 90 },
  { box: (at) => ({ right: 0, top: `${at}%` }), turn: -90 },
  { box: () => ({ bottom: -20, left: -20 }), turn: 45 },
  { box: () => ({ bottom: -20, right: -20 }), turn: -45 },
  { box: () => ({ top: -20, left: -20 }), turn: 135 },
  { box: () => ({ top: -20, right: -20 }), turn: -135 },
];

const random = (n: number) => Math.floor(Math.random() * n);

type Peek = { cat: string; spot: number; at: number; out: boolean };

/** Eén katje tegelijk: piept, kijkt een paar seconden, duikt weg en komt later elders terug. */
export function Katjes() {
  const on = useKatjes();
  const [peek, setPeek] = useState<Peek | null>(null);

  useEffect(() => {
    if (!on) return;
    let timer: number;
    let spot = 0;
    const show = () => {
      // Nooit twee keer na elkaar op dezelfde plek.
      spot = (spot + 1 + random(SPOTS.length - 1)) % SPOTS.length;
      const next = {
        cat: CATS[random(CATS.length)] ?? "pootjes",
        spot,
        at: 8 + random(60),
        out: false,
      };
      setPeek(next);
      // Eerst verborgen tekenen, daarna pas tevoorschijn schuiven.
      timer = window.setTimeout(() => {
        setPeek({ ...next, out: true });
        timer = window.setTimeout(() => {
          setPeek({ ...next, out: false });
          timer = window.setTimeout(show, 5000 + random(9000));
        }, 3500);
      }, 100);
    };
    timer = window.setTimeout(show, 600);
    return () => {
      window.clearTimeout(timer);
      setPeek(null);
    };
  }, [on]);

  const place = peek ? SPOTS[peek.spot] : undefined;
  if (!on || !peek || !place) return null;

  const extra = extraFor(new Date());
  const head = HEADS[peek.cat];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed z-30"
      style={{
        ...place.box(peek.at),
        width: WIDTH,
        transform: `rotate(${place.turn}deg)`,
      }}
    >
      <div
        key={`${peek.cat}-${peek.spot}`}
        className={`relative transition duration-700 ease-out motion-reduce:transform-none motion-reduce:transition-opacity dark:drop-shadow-[0_0_3px_rgba(255,255,255,0.7)] ${
          peek.out ? "translate-y-0 opacity-100" : "translate-y-full opacity-0"
        }`}
      >
        <img src={`/katjes/${peek.cat}.png`} alt="" className="block w-full" />
        {extra && head ? (
          <svg
            viewBox="0 0 100 64"
            className="absolute w-[46%] -translate-x-1/2 -translate-y-full overflow-visible"
            style={{ left: `${head.x}%`, top: `${head.y}%`, rotate: `${head.tilt}deg`, transformOrigin: "50% 100%" }}
          >
            {DRAWINGS[extra]}
          </svg>
        ) : null}
      </div>
    </div>
  );
}

/** Schakelaar bij Instellingen. */
export function KatjesSection() {
  const on = useKatjes();
  return (
    <section className="space-y-2 border-t pt-6">
      <div className="flex items-center justify-between gap-4">
        <label htmlFor="katjes" className="text-lg font-semibold">
          Piepende katjes
        </label>
        <Switch id="katjes" checked={on} onCheckedChange={setKatjes} />
      </div>
      <p className="text-xs text-muted-foreground">
        Af en toe komt er een katje om een hoekje kijken, soms aangekleed voor
        het seizoen. Geldt alleen op dit toestel.
      </p>
    </section>
  );
}
