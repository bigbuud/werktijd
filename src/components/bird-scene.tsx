import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

/**
 * Vogel-animatie voor het prikscherm, in de kleuren van de app.
 * - "ochtend": de vogel vliegt van rechtsboven naar de tak en blijft zitten (na inprikken).
 * - "avond": de vogel zet af van de tak en vliegt weg (na uitprikken); daarna blijft de tak leeg.
 * Bij `playKey` 0 staat de eindsituatie er meteen, zonder animatie. Een tik op de scène speelt hem opnieuw af.
 */

type Mode = "ochtend" | "avond";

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
}

const PALETTES: Record<Mode, Palette> = {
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
    breast: "#2f9e6b",
    breastOpacity: 0.55,
    head: "#2f9e6b",
    headOpacity: 0.4,
    eye: "#eaf8ec",
    eyeShine: "#0b2a1f",
    tailA: "#f08a24",
    tailB: "#c9690f",
    beakA: "#f5c518",
    beakB: "#e8590c",
    legs: "#c9690f",
    wingFront: "#f08a24",
    wingFrontTip: "#c9690f",
    wingBack: "#c9690f",
    wingBackTip: "#8f4a0a",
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
    breast: "#f5c518",
    breastOpacity: 0.45,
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
    wingFrontTip: "#c9690f",
    wingBack: "#c9690f",
    wingBackTip: "#8f4a0a",
  },
};

const DURATION = 4; // seconden per animatie

interface Els {
  bird: SVGGElement;
  legs: SVGGElement;
  branch: SVGGElement;
  wingFront: SVGPathElement;
  wingFrontTip: SVGPolygonElement;
  wingBack: SVGPathElement;
  wingBackTip: SVGPolygonElement;
}

function setWings(els: Els, progress: number, flapIntensity: number) {
  const flapPhase = progress * Math.PI * 2 * 9;
  const flapY = Math.sin(flapPhase) * 48 * flapIntensity;
  const flapCurve = Math.cos(flapPhase) * 18 * flapIntensity;
  els.wingFront.setAttribute(
    "d",
    `M -6 -2 C ${(-15 + flapCurve * 0.5).toFixed(1)} ${(-10 + flapY * 0.6).toFixed(1)}, ${(-38 - flapCurve).toFixed(1)} ${(-15 + flapY).toFixed(1)}, ${(-22 - flapCurve * 0.5).toFixed(1)} ${(flapY * 1.15).toFixed(1)} C -5 ${(flapY * 0.65).toFixed(1)}, 10 2, 14 0 Z`,
  );
  const tfx = -22 - flapCurve * 0.5;
  const tfy = flapY * 1.15;
  els.wingFrontTip.setAttribute(
    "points",
    `${tfx.toFixed(1)},${tfy.toFixed(1)} ${(tfx + 9).toFixed(1)},${(tfy - 7).toFixed(1)} ${(tfx + 7).toFixed(1)},${(tfy + 7).toFixed(1)}`,
  );
  const backY = Math.sin(flapPhase - 0.45) * 42 * flapIntensity;
  const backCurve = Math.cos(flapPhase - 0.45) * 15 * flapIntensity;
  els.wingBack.setAttribute(
    "d",
    `M 2 -4 C ${(-5 + backCurve * 0.5).toFixed(1)} ${(-12 + backY * 0.6).toFixed(1)}, ${(-26 - backCurve).toFixed(1)} ${(-18 + backY).toFixed(1)}, ${(-12 - backCurve * 0.5).toFixed(1)} ${(backY * 1.1).toFixed(1)} C 4 ${(backY * 0.6).toFixed(1)}, 16 -2, 20 -3 Z`,
  );
  const tbx = -12 - backCurve * 0.5;
  const tby = backY * 1.1;
  els.wingBackTip.setAttribute(
    "points",
    `${tbx.toFixed(1)},${tby.toFixed(1)} ${(tbx + 8).toFixed(1)},${(tby - 6).toFixed(1)} ${(tbx + 6).toFixed(1)},${(tby + 6).toFixed(1)}`,
  );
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
    // Van rechtsboven (1080, -70) naar de tak (255, 382), landt op 78% en veert dan na.
    const landing = 0.78;
    const fp = Math.min(p / landing, 1);
    const ease = 1 - Math.pow(1 - fp, 1.85);
    const wave = Math.sin(fp * Math.PI * 5) * 9 * Math.sin(fp * Math.PI);
    x = 1080 + (255 - 1080) * ease;
    y = -70 + (382 + 70) * ease + wave;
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
    // Van de tak (255, 382) naar rechtsboven (1080, -70), verdwijnt op het einde.
    const wave = Math.sin(p * Math.PI * 6) * 8 * Math.min(p * 4, 1);
    x = 255 + (1080 - 255) * p;
    y = 382 + (-70 - 382) * Math.pow(p, 1.15) + wave;
    tilt = -18 - Math.sin(p * Math.PI) * 10;
    if (p > 0.92) opacity = Math.max(0, (1 - p) / 0.08);
    legTuck = Math.min(1, Math.max(0, p * 6));
    if (p > 0.08 && p < 0.3) {
      const bp = (p - 0.08) / 0.22;
      bounce = Math.sin(bp * Math.PI * 2) * 3.5 * (1 - bp);
    }
    flap = Math.min(p * 8, 1);
  }

  els.bird.setAttribute("transform", `translate(${x.toFixed(2)}, ${y.toFixed(2)})${mirror} rotate(${tilt.toFixed(2)})`);
  els.bird.setAttribute("opacity", opacity.toFixed(2));
  els.legs.setAttribute("transform", `rotate(${(-72 * legTuck).toFixed(1)} 8 11)`);
  els.legs.setAttribute("opacity", (1 - legTuck * 0.55).toFixed(2));
  els.branch.setAttribute("transform", `translate(0, ${bounce.toFixed(2)})`);
  setWings(els, p, flap);
}

export function BirdScene({
  mode,
  playKey = 0,
  className,
  children,
}: {
  mode: Mode;
  /** Verhoog deze waarde om de animatie af te spelen; 0 toont meteen de eindsituatie. */
  playKey?: number;
  className?: string;
  /** Tekst bovenop de scène (bij de avond: "Klaar voor vandaag"). */
  children?: React.ReactNode;
}) {
  const c = PALETTES[mode];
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
      wingFront: q<SVGPathElement>("[data-wing-front]"),
      wingFrontTip: q<SVGPolygonElement>("[data-wing-front-tip]"),
      wingBack: q<SVGPathElement>("[data-wing-back]"),
      wingBackTip: q<SVGPolygonElement>("[data-wing-back-tip]"),
    };
  };

  // Eindsituatie meteen, ook bij een nieuw scherm zonder animatie.
  useLayoutEffect(() => {
    const e = els();
    if (e) draw(mode, e, 1);
  }, [mode]);

  useEffect(() => {
    if (playKey === 0 && replay === 0) return;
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
      className={cn("relative aspect-[10/6] w-full overflow-hidden rounded-[2rem] md:aspect-[10/4]", className)}
      style={{ background: c.bg }}
    >
      <svg
        ref={ref}
        role="img"
        aria-label={mode === "ochtend" ? "Een vogel landt op een tak" : "Een vogel vliegt weg van een tak"}
        viewBox="0 0 1000 500"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full cursor-pointer"
        onClick={() => setReplay((n) => n + 1)}
      >
        <rect width="1000" height="500" fill={c.bg} />
        <circle cx="760" cy="145" r="115" fill={c.disc} />
        <circle cx="760" cy="145" r="60" fill={c.glow} opacity={c.glowOpacity} />

        <g data-branch>
          <path d="M -20 430 L 210 385 L 360 398 L 355 415 L 205 408 L -20 465 Z" fill={c.branch} />
          <path d="M 140 398 L 230 345 L 236 353 L 160 401 Z" fill={c.branch} />
          <polygon points="230,345 265,330 250,358" fill={c.leafA} />
          <polygon points="355,398 395,388 375,416" fill={c.leafB} />
          <circle cx="195" cy="368" r="10" fill={c.dot} opacity={c.dotOpacity} />
        </g>

        <g data-bird>
          <path data-wing-back fill={c.wingBack} />
          <polygon data-wing-back-tip fill={c.wingBackTip} opacity="0.85" />
          <g data-legs stroke={c.legs} strokeWidth="2.4" strokeLinecap="round" fill="none">
            <path d="M 4 11 L 2 25 M 2 25 L -3 28 M 2 25 L 3 29 M 2 25 L 8 28" />
            <path d="M 13 11 L 12 24 M 12 24 L 7 27 M 12 24 L 14 28 M 12 24 L 19 27" />
          </g>
          <path
            d="M -34 5 C -24 -13, -4 -18, 10 -13 C 18 -21, 32 -15, 39 -3 C 30 8, 24 9, 8 15 C -10 19, -26 14, -34 5 Z"
            fill={c.body}
          />
          <path
            d="M -20 6 C -8 -5, 10 -7, 24 -2 C 14 10, -6 11, -20 6 Z"
            fill={c.breast}
            opacity={c.breastOpacity}
          />
          <path
            d="M 10 -13 C 18 -21, 32 -15, 39 -3 C 33 -7, 22 -11, 10 -13 Z"
            fill={c.head}
            opacity={c.headOpacity}
          />
          <circle cx="27" cy="-6" r="3" fill={c.eye} />
          <circle cx="28.2" cy="-6.8" r="0.9" fill={c.eyeShine} />
          <polygon points="-30,3 -56,-9 -48,9" fill={c.tailA} />
          <polygon points="-30,5 -53,1 -49,13" fill={c.tailB} />
          <polygon points="38,-5 52,0 37,3" fill={c.beakA} />
          <polygon points="38,-4 46,-1.5 37,1" fill={c.beakB} />
          <path data-wing-front fill={c.wingFront} />
          <polygon data-wing-front-tip fill={c.wingFrontTip} opacity="0.85" />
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
