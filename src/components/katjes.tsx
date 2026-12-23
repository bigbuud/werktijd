import {
  useEffect,
  useRef,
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

const LEGS = [
  { x: 52, delay: "0s", far: true },
  { x: 108, delay: "-0.35s", far: true },
  { x: 38, delay: "-0.35s", far: false },
  { x: 94, delay: "0s", far: false },
];

/** Katje van opzij, kijkt naar rechts; de pootjes staan op de onderrand van de tekening. */
export function WandelKat() {
  const leg = (l: (typeof LEGS)[number]) => (
    <path
      key={l.x}
      className="kat-poot"
      style={{ animationDelay: l.delay, transformOrigin: `${l.x + 7}px 76px` }}
      d={`M${l.x} 72 h14 v32 q9 1 9 8 h-21 q-3 0 -2 -5 z`}
      fill={l.far ? "#2b2b2b" : "#050505"}
    />
  );
  return (
    <svg viewBox="0 0 180 112" className="block w-full overflow-visible">
      <path
        className="kat-staart"
        d="M36 70 C6 66 6 40 16 26 C22 16 34 20 30 28"
        fill="none"
        stroke="#050505"
        strokeWidth="11"
        strokeLinecap="round"
      />
      {LEGS.filter((l) => l.far).map(leg)}
      <ellipse cx="80" cy="70" rx="53" ry="25" fill="#050505" />
      {LEGS.filter((l) => !l.far).map(leg)}
      <path
        d="M100 34 L104 2 L126 20 Z M140 20 L164 4 L163 38 Z"
        fill="#050505"
      />
      <path
        d="M106 28 L108 11 L119 21 Z M147 21 L159 13 L159 30 Z"
        fill="#808080"
      />
      <ellipse cx="133" cy="45" rx="35" ry="30" fill="#050505" />
      {[120, 150].map((x) => (
        <g key={x}>
          <circle cx={x} cy="41" r="11" fill="#fff" />
          <circle cx={x + 2} cy="42" r="6" fill="#050505" />
          <circle cx={x + 4} cy="39" r="2" fill="#fff" />
        </g>
      ))}
      <path d="M132 53 h8 l-4 5 z" fill="#808080" />
      <path
        d="M129 62 q4 5 7 -1 q3 6 7 1 M112 55 L86 50 M112 60 L88 64 M158 55 L180 49 M158 60 L179 65"
        fill="none"
        stroke="#777"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

const CSS = `
.kat-poot { animation: kat-stap .7s ease-in-out infinite alternate; }
.kat-staart { transform-origin: 36px 70px; animation: kat-zwaai 1.6s ease-in-out infinite alternate; }
@keyframes kat-stap { from { transform: rotate(18deg); } to { transform: rotate(-18deg); } }
@keyframes kat-zwaai { from { transform: rotate(-8deg); } to { transform: rotate(10deg); } }
`;

const SIZE = 110;

/**
 * Routes: van begin tot eind buiten beeld. Over de onderrand (beide richtingen) of omhoog langs
 * de linker- of rechterkant.
 */
const ROUTES: {
  box: CSSProperties;
  from: string;
  to: string;
  climb: boolean;
}[] = [
  {
    box: { bottom: 0, left: 0 },
    from: `translateX(-${SIZE}px)`,
    to: "translateX(100vw)",
    climb: false,
  },
  {
    box: { bottom: 0, left: 0 },
    from: "translateX(100vw) scaleX(-1)",
    to: `translateX(-${SIZE}px) scaleX(-1)`,
    climb: false,
  },
  // Gedraaid rond het midden: de verschuiving zet de pootjes precies tegen de zijrand.
  {
    box: { top: 0, right: -21 },
    from: "translateY(100vh) rotate(-90deg)",
    to: `translateY(-${SIZE}px) rotate(-90deg)`,
    climb: true,
  },
  {
    box: { top: 0, left: -21 },
    from: "translateY(100vh) rotate(90deg) scaleX(-1)",
    to: `translateY(-${SIZE}px) rotate(90deg) scaleX(-1)`,
    climb: true,
  },
];

/** Af en toe stapt een katje over de onderrand of klimt het langs een zijkant omhoog. */
function Wandelaar() {
  const [trip, setTrip] = useState<{ route: number; n: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Bij "minder beweging" blijft het bij de piepende katjes.
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let timer: number;
    let n = 0;
    const go = () => {
      setTrip({ route: random(ROUTES.length), n: n++ });
      timer = window.setTimeout(go, 25000 + random(20000));
    };
    timer = window.setTimeout(go, 3000);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const route = trip ? ROUTES[trip.route] : undefined;
    if (!route) return;
    const anim = ref.current?.animate?.(
      [{ transform: route.from }, { transform: route.to }],
      {
        duration: route.climb ? 14000 : 12000,
        easing: "linear",
        fill: "both",
      },
    );
    return () => anim?.cancel();
  }, [trip]);

  const route = trip ? ROUTES[trip.route] : undefined;
  if (!route) return null;

  return (
    <div
      key={trip?.n}
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none fixed z-30 dark:drop-shadow-[0_0_3px_rgba(255,255,255,0.7)]"
      style={{ ...route.box, width: SIZE, transform: route.from }}
    >
      <style>{CSS}</style>
      <WandelKat />
    </div>
  );
}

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
  if (!on) return null;

  return (
    <>
      <Wandelaar />
      {peek && place ? (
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
              peek.out
                ? "translate-y-0 opacity-100"
                : "translate-y-full opacity-0"
            }`}
          />
        </div>
      ) : null}
    </>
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
        Katjes piepen om hoekjes, wandelen onderaan en klimmen langs de
        zijkanten. Geldt alleen op dit toestel.
      </p>
    </section>
  );
}
