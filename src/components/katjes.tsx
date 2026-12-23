import {
  useEffect,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";

import { Switch } from "@/components/ui/switch";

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
      <img
        key={`${peek.cat}-${peek.spot}`}
        src={`/katjes/${peek.cat}.png`}
        alt=""
        className={`block w-full transition duration-700 ease-out motion-reduce:transform-none motion-reduce:transition-opacity dark:drop-shadow-[0_0_3px_rgba(255,255,255,0.7)] ${
          peek.out ? "translate-y-0 opacity-100" : "translate-y-full opacity-0"
        }`}
      />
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
        Af en toe komt er een katje om een hoekje kijken. Geldt alleen op dit
        toestel.
      </p>
    </section>
  );
}
