/** Strand met palmbomen als achtergrond van de weekendmelding (foto zonder tekst; de tekst staat erboven). */
export function BeachBanner({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-52 w-full overflow-hidden rounded-[2rem] md:aspect-[1638/398] md:min-h-0">
      <img
        src="/weekend-strand.jpg"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 h-full w-full object-cover object-left"
      />
      <div className="relative flex min-h-52 items-center justify-center pl-28 pr-6 text-center text-[oklch(0.27_0.055_160)] md:absolute md:inset-0 md:min-h-0 md:px-28">
        {children}
      </div>
    </div>
  );
}
