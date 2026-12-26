/** De kleur van de lucht op het prikvenster, volgens het uur en de zonsopgang en -ondergang. */
export type SkyPhase = "nacht" | "ochtendgloren" | "dag" | "avondrood";

export interface Sky {
  phase: SkyPhase;
  background: string;
  /** Lichte tekst op een donkere lucht, anders donkere tekst. */
  light: boolean;
}

const SKIES: Record<SkyPhase, Omit<Sky, "phase">> = {
  nacht: { background: "linear-gradient(180deg,#0b1636,#27365f)", light: true },
  ochtendgloren: { background: "linear-gradient(180deg,#b9d4f5,#ffd9b8 60%,#ffc48a)", light: false },
  dag: { background: "linear-gradient(180deg,#8ecdf7,#d9f0ff)", light: false },
  avondrood: { background: "linear-gradient(180deg,#c3b4ec,#ffb3a0 60%,#ffc078)", light: false },
};

/** Ongeveer het uur van zonsopgang en -ondergang in België, per maand (als het weerbericht ontbreekt). */
const SUN: [string, string][] = [
  ["08:35", "17:10"], ["07:50", "18:05"], ["06:55", "18:55"], ["06:45", "20:45"],
  ["05:50", "21:30"], ["05:30", "22:00"], ["05:50", "21:45"], ["06:35", "20:55"],
  ["07:25", "19:50"], ["08:10", "18:45"], ["08:00", "16:55"], ["08:40", "16:40"],
];

const minutes = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));

export function skyFor(now: Date, sunrise?: string, sunset?: string): Sky {
  const [defaultRise, defaultSet] = SUN[now.getMonth()]!;
  const t = now.getHours() * 60 + now.getMinutes();
  const rise = minutes(sunrise ?? defaultRise);
  const set = minutes(sunset ?? defaultSet);
  const phase: SkyPhase =
    t < rise - 45 || t > set + 45
      ? "nacht"
      : t <= rise + 60
        ? "ochtendgloren"
        : t >= set - 60
          ? "avondrood"
          : "dag";
  return { phase, ...SKIES[phase] };
}
