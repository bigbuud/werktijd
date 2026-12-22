import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { yearSeasonOf, type YearSeason } from "@/lib/dates";
import { cn } from "@/lib/utils";

import { BranchDecor, branchLeafColors, SkyDecor } from "./season-decor";

/**
 * Vogel-animatie voor het prikscherm, in de kleuren van de app.
 * - "ochtend": de vogel vliegt van rechtsboven naar de tak en blijft zitten (na inprikken).
 * - "avond": de vogel zet af van de tak en vliegt weg (na uitprikken); daarna blijft de tak leeg.
 * - "leeg": nog niet ingeprikt; enkel de lege tak, de vogel komt pas na het inprikken.
 * Bij `playKey` 0 staat de eindsituatie er meteen, zonder animatie. Een tik op de scène speelt hem opnieuw af.
 * Het seizoen kleurt de scène bij: sneeuw in de winter, verse blaadjes in de lente,
 * zon en een vlieger in de zomer, herfstbladeren in de herfst.
 */

type Mode = "ochtend" | "avond" | "leeg";
type Tone = "ochtend" | "avond";

interface Palette {
  bg: string;
  disc: string;
  glow: string;
  glowOpacity: number;
  branch: string;
  leafA: string;
  leafB: string;
  dot: string;
  dotOpacity: number;
  body: string;
  breast: string;
  breastOpacity: number;
  head: string;
  headOpacity: number;
  eye: string;
  eyeShine: string;
  tailA: string;
  tailB: string;
  beakA: string;
  beakB: string;
  legs: string;
  wingFront: string;
  wingFrontTip: string;
  wingBack: string;
  wingBackTip: string;
  wingLine: string;
  wingBar: string;
  eyeRing: string;
}

const PALETTES: Record<Tone, Palette> = {
  // Lichte munt-achtergrond, gele zon, donkergroene tak en vogel met oranje vleugels.
  ochtend: {
    bg: "#eaf8ec",
    disc: "#d4efd6",
    glow: "#f5c518",
    glowOpacity: 0.4,
    branch: "#0f4a30",
    leafA: "#f08a24",
    leafB: "#f5c518",
    dot: "#0f4a30",
    dotOpacity: 0.25,
    body: "#0f4a30",
    breast: "#f08a24",
    breastOpacity: 1,
    head: "#2f9e6b",
    headOpacity: 0.45,
    eye: "#eaf8ec",
    eyeShine: "#0b2a1f",
    tailA: "#f08a24",
    tailB: "#c9690f",
    beakA: "#f5c518",
    beakB: "#e8590c",
    legs: "#b8651a",
    wingFront: "#2f8f62",
    wingFrontTip: "#2f8f62",
    wingBack: "#0b3a26",
    wingBackTip: "#0b3a26",
    wingLine: "#0b2a1f",
    wingBar: "#f08a24",
    eyeRing: "#eaf8ec",
  },
  // Diepgroene schemering, gele maan, romige vogel met oranje vleugels.
  avond: {
    bg: "#0b2a1f",
    disc: "#12392b",
    glow: "#f5c518",
    glowOpacity: 0.18,
    branch: "#1f5a40",
    leafA: "#e8590c",
    leafB: "#f5c518",
    dot: "#eaf8ec",
    dotOpacity: 0.8,
    body: "#eaf8ec",
    breast: "#f6d98a",
    breastOpacity: 1,
    head: "#f08a24",
    headOpacity: 0.35,
    eye: "#0f4a30",
    eyeShine: "#eaf8ec",
    tailA: "#f08a24",
    tailB: "#c9690f",
    beakA: "#f5c518",
    beakB: "#e8590c",
    legs: "#f08a24",
    wingFront: "#f08a24",
    wingFrontTip: "#f08a24",
    wingBack: "#c9690f",
    wingBackTip: "#c9690f",
    wingLine: "#8f4a0a",
    wingBar: "#f5c518",
    eyeRing: "#f5c518",
  },
};

type Tint = Partial<
  Pick<Palette, "bg" | "disc" | "glow" | "glowOpacity" | "leafA" | "leafB">
> & { glowR?: number };

/** Lichte seizoensaanpassing bovenop de basiskleuren. */
const TINTS: Record<YearSeason, Record<Tone, Tint>> = {
  lente: { ochtend: { bg: "#eefae6", disc: "#d9f0cc" }, avond: {} },
  zomer: {
    ochtend: { bg: "#e3f5f2", disc: "#c8ebe6", glowOpacity: 0.65, glowR: 80 },
    avond: { glowOpacity: 0.3, glowR: 80 },
  },
  herfst: {
    ochtend: { bg: "#f8efdc", disc: "#f1dfb9", glow: "#e8590c", glowOpacity: 0.3 },
    avond: {},
  },
  winter: {
    ochtend: { bg: "#cfe0ec", disc: "#bdd3e3", glowOpacity: 0.25 },
    avond: { glowOpacity: 0.1 },
  },
};

function paletteFor(
  tone: Tone,
  season: YearSeason,
): Palette & { glowR: number } {
  const leaves = branchLeafColors(season);
  const own: Tint = TINTS[season][tone];
  return {
    ...PALETTES[tone],
    ...(leaves ? { leafA: leaves.a, leafB: leaves.b } : {}),
    ...own,
    glowR: own.glowR ?? 60,
  };
}

/** Vleugelvorm in lokale coördinaten: schouder in (0,0), de vleugel wijst naar achteren (-x). */
const WING =
  "M 8 -3 C -6 -15, -38 -15, -70 -3 L -62 2 L -64 7 L -53 5 L -54 11 L -42 8 L -41 13 L -29 9 L -27 13 L -14 9 C -4 9, 8 6, 8 -3 Z";
/** Streepjes die de slag- en armpennen aangeven. */
const FEATHERS = "M -4 4 L -60 3 M -4 1 L -52 6 M -6 6 L -38 12 M -8 -3 L -62 -1";

const DURATION = 4; // seconden per animatie

interface Els {
  bird: SVGGElement;
  legs: SVGGElement;
  branch: SVGGElement;
  wingFront: SVGGElement;
  wingBack: SVGGElement;
}

/** Schouderpunt van de vleugels in de vogelcoördinaten. */
const SHOULDER = "translate(6 -7)";

/** Vleugels slaan als geheel om de schouder (zoals bij een echte vogel), met de achterste vleugel iets vertraagd. */
function setWings(els: Els, progress: number, flapIntensity: number) {
  const phase = progress * Math.PI * 2 * 11;
  const folded = -8;
  const angle = (lag: number) => {
    const flapping = 22 + Math.sin(phase - lag) * 52;
    return folded * (1 - flapIntensity) + flapping * flapIntensity;
  };
  // Tijdens de neerslag iets korter (perspectief), bij de opslag volledig gestrekt.
  const squash = (lag: number) => 1 - 0.18 * flapIntensity * Math.max(0, -Math.sin(phase - lag));
  els.wingFront.setAttribute("transform", `${SHOULDER} rotate(${angle(0).toFixed(1)}) scale(1 ${squash(0).toFixed(2)})`);
  els.wingBack.setAttribute("transform", `${SHOULDER} translate(5 1) rotate(${angle(0.5).toFixed(1)}) scale(0.92 ${squash(0.5).toFixed(2)})`);
}

/** Tekent één beeld van de animatie; `p` loopt van 0 (begin) tot 1 (einde, ook de rustpositie). */
function draw(mode: Mode, els: Els, p: number) {
  let x: number;
  let y: number;
  let tilt: number;
  let opacity = 1;
  let legTuck: number;
  let bounce = 0;
  let flap: number;
  let mirror = "";

  if (mode === "ochtend") {
    // Van rechtsboven (1080, -70) naar de tak (255, 364), landt op 78% en veert dan na.
    const landing = 0.78;
    const fp = Math.min(p / landing, 1);
    const ease = 1 - Math.pow(1 - fp, 1.85);
    const wave = Math.sin(fp * Math.PI * 5) * 9 * Math.sin(fp * Math.PI);
    x = 1080 + (255 - 1080) * ease;
    y = -70 + (364 + 70) * ease + wave;
    tilt = fp >= 1 ? -4 : -14 + Math.sin(fp * Math.PI) * 18;
    if (p < 0.07) opacity = p / 0.07;
    legTuck = fp >= 1 ? 0 : Math.min(1, Math.max(0, (1 - fp) * 3));
    if (p >= landing) {
      const bp = (p - landing) / (1 - landing);
      bounce = Math.sin(bp * Math.PI * 2.5) * 4 * (1 - bp);
    }
    flap = fp > 0.85 ? Math.max(0, 1 - (fp - 0.85) / 0.15) : 1;
    mirror = " scale(-1, 1)"; // naar links, richting de tak
  } else {
    // Van de tak (255, 364) naar rechtsboven (1080, -70), verdwijnt op het einde.
    const wave = Math.sin(p * Math.PI * 6) * 8 * Math.min(p * 4, 1);
    x = 255 + (1080 - 255) * p;
    y = 364 + (-70 - 364) * Math.pow(p, 1.15) + wave;
    tilt = -18 - Math.sin(p * Math.PI) * 10;
    if (p > 0.92) opacity = Math.max(0, (1 - p) / 0.08);
    legTuck = Math.min(1, Math.max(0, p * 6));
    if (p > 0.08 && p < 0.3) {
      const bp = (p - 0.08) / 0.22;
      bounce = Math.sin(bp * Math.PI * 2) * 3.5 * (1 - bp);
    }
    flap = Math.min(p * 8, 1);
  }

  els.bird.setAttribute("transform", `translate(${x.toFixed(2)}, ${y.toFixed(2)})${mirror} rotate(${tilt.toFixed(2)}) scale(1.2)`);
  els.bird.setAttribute("opacity", opacity.toFixed(2));
  els.legs.setAttribute("transform", `rotate(${(-80 * legTuck).toFixed(1)} 4 18)`);
  els.legs.setAttribute("opacity", (1 - legTuck * 0.55).toFixed(2));
  els.branch.setAttribute("transform", `translate(0, ${bounce.toFixed(2)})`);
  setWings(els, p, flap);
}

export function BirdScene({
  mode,
  playKey = 0,
  now,
  className,
  children,
}: {
  mode: Mode;
  /** Bepaalt het seizoen; standaard het huidige moment. */
  now?: Date;
  /** Verhoog deze waarde om de animatie af te spelen; 0 toont meteen de eindsituatie. */
  playKey?: number;
  className?: string;
  /** Tekst bovenop de scène (bij de avond: "Klaar voor vandaag"). */
  children?: React.ReactNode;
}) {
  const tone: Tone = mode === "avond" ? "avond" : "ochtend";
  const season = yearSeasonOf(now ?? new Date());
  const c = paletteFor(tone, season);
  const leaves = branchLeafColors(season);
  const ref = useRef<SVGSVGElement>(null);
  const [replay, setReplay] = useState(0);

  const els = (): Els | null => {
    const svg = ref.current;
    if (!svg) return null;
    const q = <T extends Element>(s: string) => svg.querySelector(s) as T;
    return {
      bird: q<SVGGElement>("[data-bird]"),
      legs: q<SVGGElement>("[data-legs]"),
      branch: q<SVGGElement>("[data-branch]"),
      wingFront: q<SVGGElement>("[data-wing-front]"),
      wingBack: q<SVGGElement>("[data-wing-back]"),
    };
  };

  // Eindsituatie meteen, ook bij een nieuw scherm zonder animatie.
  useLayoutEffect(() => {
    const e = els();
    if (!e) return;
    // Lege tak: de vogel staat nog buiten beeld, net voor hij binnenvliegt.
    if (mode === "leeg") draw("ochtend", e, 0);
    else draw(mode, e, 1);
  }, [mode]);

  useEffect(() => {
    if (mode === "leeg" || (playKey === 0 && replay === 0)) return;
    const e = els();
    if (!e) return;
    const reduced = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      draw(mode, e, 1);
      return;
    }
    let raf = 0;
    let start: number | null = null;
    const step = (t: number) => {
      if (start === null) start = t;
      const p = Math.min((t - start) / 1000 / DURATION, 1);
      draw(mode, e, p);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    draw(mode, e, 0);
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [mode, playKey, replay]);

  return (
    <div
      data-season={season}
      className={cn("relative aspect-[10/6] w-full overflow-hidden rounded-[2rem] md:aspect-[10/4]", className)}
      style={{ background: c.bg }}
    >
      <svg
        ref={ref}
        role="img"
        aria-label={
          mode === "leeg"
            ? "Een lege tak"
            : mode === "ochtend"
              ? "Een vogel landt op een tak"
              : "Een vogel vliegt weg van een tak"
        }
        viewBox="0 0 1000 500"
        preserveAspectRatio="xMidYMid slice"
        className={cn(
          "absolute inset-0 h-full w-full",
          mode !== "leeg" && "cursor-pointer",
        )}
        onClick={() => mode !== "leeg" && setReplay((n) => n + 1)}
      >
        <rect width="1000" height="500" fill={c.bg} />
        <circle cx="760" cy="145" r="115" fill={c.disc} />
        <circle cx="760" cy="145" r={c.glowR} fill={c.glow} opacity={c.glowOpacity} />

        <SkyDecor season={season} night={tone === "avond"} />

        <g data-branch>
          <path d="M -20 428 C 60 412, 140 392, 215 386 C 270 384, 320 393, 362 398 L 358 413 C 320 410, 270 406, 215 407 C 140 412, 60 440, -20 468 Z" fill={c.branch} />
          <path d="M 20 426 C 90 410, 150 398, 210 394 M 30 446 C 100 428, 160 414, 230 400" stroke={c.dot} strokeOpacity="0.25" strokeWidth="1.4" fill="none" strokeLinecap="round" />
          <path d="M 140 398 C 170 376, 200 356, 232 344 L 238 351 C 214 366, 186 384, 160 404 Z" fill={c.branch} />
          <path d="M 330 398 C 350 390, 372 382, 392 372 L 394 378 C 376 390, 358 398, 338 408 Z" fill={c.branch} />
          {leaves === null ? null : (
            <>
              <path d="M 232 345 C 242 328, 262 322, 280 326 C 272 342, 252 352, 236 349 Z" fill={c.leafA} />
              <path d="M 236 346 L 272 332" stroke={c.branch} strokeOpacity="0.4" strokeWidth="1.2" />
              <path d="M 392 372 C 404 360, 424 358, 438 364 C 430 380, 410 386, 394 378 Z" fill={c.leafB} />
              <path d="M 396 374 L 430 366" stroke={c.branch} strokeOpacity="0.4" strokeWidth="1.2" />
            </>
          )}
          <circle cx="195" cy="368" r="10" fill={c.dot} opacity={c.dotOpacity} />
          <BranchDecor season={season} />
        </g>

        <g data-bird>
          {/* Achterste vleugel (verder van ons af) */}
          <g data-wing-back>
            <path d={WING} fill={c.wingBack} />
            <path d={FEATHERS} fill="none" stroke={c.wingLine} strokeWidth="1.1" strokeLinecap="round" opacity="0.7" />
          </g>
          {/* Poten met tenen die de tak grijpen */}
          <g data-legs stroke={c.legs} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <path d="M -2 17 L -3 25 M -3 25 L -10 27 M -3 25 L 4 27.5 M -3 25 L -1 29" />
            <path d="M 8 18 L 8 26 M 8 26 L 1 28.5 M 8 26 L 15 28 M 8 26 L 10 30" />
          </g>
          {/* Staart */}
          <path d="M -32 3 L -76 -3 L -71 4 L -79 11 L -72 16 L -32 15 Z" fill={c.tailA} />
          <path d="M -32 6 L -70 2 M -32 9 L -72 10 M -32 12 L -66 15" stroke={c.tailB} strokeWidth="1.1" fill="none" opacity="0.8" />
          {/* Lijf: kop, rug, buik */}
          <path
            d="M 24 -28 C 32 -29, 39 -23, 41 -15 C 40 -9, 37 -4, 33 3 C 31 13, 20 23, 3 23 C -12 23, -26 18, -40 11 C -38 3, -34 -3, -26 -8 C -14 -17, 0 -21, 9 -24 C 14 -27, 19 -28, 24 -28 Z"
            fill={c.body}
          />
          {/* Borst en keel */}
          <path
            d="M 40 -13 C 38 -6, 35 -1, 31 6 C 28 15, 17 22, 3 23 C 14 14, 21 4, 25 -5 C 28 -9, 34 -11, 40 -13 Z"
            fill={c.breast}
          />
          {/* Kruin */}
          <path d="M 24 -28 C 32 -29, 39 -23, 41 -15 C 34 -20, 26 -23, 14 -23 C 18 -26, 21 -28, 24 -28 Z" fill={c.head} opacity={c.headOpacity} />
          {/* Veertjes op de buik */}
          <path d="M -8 17 q 3 -3 6 0 M -18 13 q 3 -3 6 0 M 2 12 q 3 -3 6 0" stroke={c.wingLine} strokeWidth="0.9" fill="none" opacity="0.35" strokeLinecap="round" />
          {/* Snavel */}
          <path d="M 39 -19 C 47 -17, 53 -13, 57 -10 C 50 -10, 44 -10.5, 39 -11 Z" fill={c.beakA} />
          <path d="M 39 -11 C 45 -10.8, 51 -10.4, 57 -10 C 52 -6.5, 45 -6, 38.5 -6.5 Z" fill={c.beakB} />
          {/* Oog met lichte rand en glans */}
          <circle cx="30" cy="-17" r="4.6" fill={c.eyeRing} opacity="0.85" />
          <circle cx="30.5" cy="-17" r="3.1" fill={c.eye} />
          <circle cx="31.5" cy="-18" r="1" fill={c.eyeShine} />
          {/* Voorste vleugel */}
          <g data-wing-front>
            <path d={WING} fill={c.wingFront} />
            <path d={FEATHERS} fill="none" stroke={c.wingLine} strokeWidth="1.2" strokeLinecap="round" opacity="0.8" />
            <path d="M -2 -4 C -14 -10, -30 -9, -44 -6" stroke={c.wingBar} strokeWidth="3.2" fill="none" strokeLinecap="round" opacity="0.95" />
          </g>
        </g>
      </svg>
      {children ? (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-start pt-[10%] px-6 md:justify-center md:pt-0 text-center">
          {children}
        </div>
      ) : null}
    </div>
  );
}
