import type { CSSProperties } from "react";

import type { YearSeason } from "@/lib/dates";

/**
 * Seizoensdecor voor de vogelscène (viewBox 1000×500).
 * - SkyDecor: achter de tak (zonnestralen, vlieger, vallende sneeuw of bladeren).
 * - BranchDecor: op de tak zelf (sneeuw, verse of herfstblaadjes); beweegt mee met de tak.
 * Vallende dingen bewegen enkel via CSS, zodat "minder beweging" ze netjes stilzet.
 */

const LEAF = "M 0 0 C 10 -14, 30 -14, 42 0 C 30 12, 10 12, 0 0 Z";

function Leaf({
  x,
  y,
  a,
  s,
  fill,
}: {
  x: number;
  y: number;
  a: number;
  s: number;
  fill: string;
}) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${a}) scale(${s})`}>
      <path d={LEAF} fill={fill} />
      <path
        d="M 2 0 L 36 0"
        stroke="#0f4a30"
        strokeOpacity="0.3"
        strokeWidth="1.3"
      />
    </g>
  );
}

/** Bladeren op de twijgen: [x, y, hoek, schaal]. */
const EXTRA_LEAVES: [number, number, number, number][] = [
  [176, 383, -62, 0.8],
  [200, 364, -135, 0.7],
  [218, 352, -80, 0.75],
  [352, 391, -20, 0.8],
  [372, 381, -100, 0.7],
  [360, 399, 8, 0.9],
  [268, 386, -70, 0.55],
  [110, 404, -55, 0.7],
];

const SPRING = ["#7ccf4a", "#a6e35a", "#5dbb3f"] as const;
const AUTUMN = ["#b83a0a", "#e08a00", "#c9690f", "#8f4a0a"] as const;

const pick = (colors: readonly string[], i: number) =>
  colors[i % colors.length] ?? "#888888";

/** Kleuren van de twee vaste bladeren: `null` = kale tak (winter), `undefined` = de standaardkleuren (zomer). */
export function branchLeafColors(
  season: YearSeason,
): { a: string; b: string } | null | undefined {
  if (season === "lente") return { a: pick(SPRING, 0), b: pick(SPRING, 1) };
  if (season === "herfst") return { a: pick(AUTUMN, 0), b: pick(AUTUMN, 1) };
  if (season === "winter") return null;
  return undefined;
}

export function BranchDecor({ season }: { season: YearSeason }) {
  if (season === "lente" || season === "herfst") {
    const colors = season === "lente" ? SPRING : AUTUMN;
    return (
      <g data-decor="blad">
        {EXTRA_LEAVES.map(([x, y, a, s], i) => (
          <Leaf key={i} x={x} y={y} a={a} s={s} fill={pick(colors, i)} />
        ))}
      </g>
    );
  }
  if (season === "winter") {
    const top =
      "M -20 428 C 60 412, 140 392, 215 386 C 270 384, 320 393, 362 398";
    return (
      <g data-decor="sneeuw" fill="none" strokeLinecap="round">
        <path
          d={top}
          stroke="#8fb0c9"
          strokeOpacity="0.55"
          strokeWidth="9"
          transform="translate(0 -2)"
        />
        <path
          d={top}
          stroke="#ffffff"
          strokeWidth="7"
          transform="translate(0 -4)"
        />
        <path
          d={top}
          stroke="#ffffff"
          strokeWidth="12"
          strokeDasharray="1 34"
          transform="translate(0 -6)"
        />
        <path
          d="M 150 392 C 180 370, 205 354, 232 343"
          stroke="#ffffff"
          strokeWidth="5"
          transform="translate(0 -3)"
        />
        <path
          d="M 340 392 C 360 385, 376 378, 392 370"
          stroke="#ffffff"
          strokeWidth="5"
          transform="translate(0 -3)"
        />
      </g>
    );
  }
  return null;
}

/** Vaste lijst, zodat de scène er elke keer hetzelfde uitziet: [x, y, grootte, drift, duur, vertraging]. */
const FALLING: [number, number, number, number, number, number][] = [
  [90, 40, 3, 30, 11, -2],
  [180, 120, 2, -20, 14, -7],
  [270, 60, 4, 25, 12, -4],
  [340, 200, 2.5, -30, 15, -10],
  [430, 30, 3, 20, 13, -1],
  [520, 150, 2, -25, 10, -6],
  [610, 80, 3.5, 30, 16, -12],
  [700, 220, 2, -15, 12, -3],
  [790, 50, 3, 25, 14, -9],
  [880, 170, 4, -20, 11, -5],
  [950, 100, 2.5, 15, 15, -8],
  [40, 260, 2, 20, 13, -11],
];

function Falling({ kind }: { kind: "sneeuw" | "blad" }) {
  const items =
    kind === "sneeuw" ? FALLING : FALLING.filter((_, i) => i % 2 === 0);
  return (
    <g data-decor={kind === "sneeuw" ? "vlokken" : "vallend"}>
      {items.map(([x, y, r, dx, dur, delay], i) => (
        <g
          key={i}
          className="season-fall"
          style={
            {
              animationDuration: `${dur * (kind === "blad" ? 1.2 : 1)}s`,
              animationDelay: `${delay}s`,
              "--dx": `${dx * (kind === "blad" ? 3 : 1)}px`,
              "--y0": `${y}px`,
              "--rot": `${kind === "blad" ? 300 + i * 40 : 0}deg`,
            } as CSSProperties
          }
        >
          {kind === "sneeuw" ? (
            <circle
              cx={x}
              cy={y}
              r={r * 1.4}
              fill="#ffffff"
              stroke="#9dbad0"
              strokeOpacity="0.6"
              strokeWidth="0.8"
            />
          ) : (
            <g
              transform={`translate(${x} ${y}) rotate(${i * 50}) scale(${0.35 + r * 0.08})`}
            >
              <path d={LEAF} fill={pick(AUTUMN, i)} />
            </g>
          )}
        </g>
      ))}
    </g>
  );
}

function Rays({ color, opacity }: { color: string; opacity: number }) {
  return (
    <g
      data-decor="stralen"
      stroke={color}
      strokeWidth="6"
      strokeLinecap="round"
      opacity={opacity}
    >
      {Array.from({ length: 14 }, (_, i) => {
        const a = (i / 14) * Math.PI * 2;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        return (
          <line
            key={i}
            x1={760 + c * 128}
            y1={145 + s * 128}
            x2={760 + c * 150}
            y2={145 + s * 150}
          />
        );
      })}
    </g>
  );
}

function Kite() {
  const bows: [number, string][] = [
    [76, "#f08a24"],
    [102, "#f5c518"],
    [128, "#2f9e6b"],
    [152, "#f08a24"],
  ];
  return (
    <g
      data-decor="vlieger"
      className="season-kite"
      style={{ transformOrigin: "470px 130px" }}
    >
      <g transform="translate(470 130)">
        <path
          d="M 0 14 Q 50 190, 130 390"
          stroke="#0f4a30"
          strokeOpacity="0.5"
          strokeWidth="1.3"
          fill="none"
        />
        <path
          d="M 0 52 C -14 70, 14 84, 0 100 S -14 130, 0 156"
          stroke="#0f4a30"
          strokeOpacity="0.7"
          strokeWidth="1.8"
          fill="none"
        />
        {bows.map(([y, c]) => (
          <path
            key={y}
            transform={`translate(0 ${y})`}
            d="M 0 0 L -9 -6 L -9 6 Z M 0 0 L 9 -6 L 9 6 Z"
            fill={c}
          />
        ))}
        <path d="M 0 -46 L 30 -8 L 0 -8 Z" fill="#f08a24" />
        <path d="M 30 -8 L 0 52 L 0 -8 Z" fill="#f5c518" />
        <path d="M 0 52 L -30 -8 L 0 -8 Z" fill="#2f9e6b" />
        <path d="M -30 -8 L 0 -46 L 0 -8 Z" fill="#0f4a30" />
        <path
          d="M 0 -46 L 0 52 M -30 -8 L 30 -8"
          stroke="#0b2a1f"
          strokeOpacity="0.45"
          strokeWidth="1.2"
        />
      </g>
    </g>
  );
}

export function SkyDecor({
  season,
  night,
}: {
  season: YearSeason;
  night: boolean;
}) {
  if (season === "winter") return <Falling kind="sneeuw" />;
  if (season === "herfst") return <Falling kind="blad" />;
  if (season === "zomer")
    return (
      <>
        <Rays color="#f5c518" opacity={night ? 0.22 : 0.6} />
        {night ? null : <Kite />}
      </>
    );
  return null;
}
