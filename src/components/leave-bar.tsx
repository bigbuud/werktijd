const nr = (n: number) =>
  new Intl.NumberFormat("nl-BE", { maximumFractionDigits: 1 }).format(n);

/**
 * Verlofbalk in drie stukken: genomen (volle kleur), gepland (gestreept, nog in de toekomst) en nog vrij (leeg).
 * Boek je meer dan je hebt, dan kleurt de balk rood.
 */
export function LeaveBar({
  done,
  planned,
  total,
}: {
  done: number;
  planned: number;
  total: number;
}) {
  const whole = Math.max(total, done + planned, 1);
  const pct = (n: number) =>
    `${(Math.min(Math.max(n, 0), whole) / whole) * 100}%`;
  const over = done + planned > total;
  const free = Math.max(total - done - planned, 0);
  const color = over ? "bg-destructive" : "bg-primary";
  const stripe = over ? "var(--destructive)" : "var(--primary)";
  return (
    <div
      role="img"
      aria-label={`${nr(done)} genomen, ${nr(planned)} gepland, ${nr(free)} nog vrij van ${nr(total)}${
        over ? ", meer geboekt dan je hebt" : ""
      }`}
      className="relative mt-3 flex h-2.5 overflow-hidden rounded-full bg-foreground/10"
    >
      <div className={`h-full ${color}`} style={{ width: pct(done) }} />
      {planned > 0 ? (
        <div
          className={`h-full ${over ? "bg-destructive/30" : "bg-primary/25"}`}
          style={{
            width: pct(planned),
            backgroundImage: `repeating-linear-gradient(135deg, ${stripe} 0 3px, transparent 3px 7px)`,
          }}
        />
      ) : null}
    </div>
  );
}
