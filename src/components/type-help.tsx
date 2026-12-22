import { CircleHelp } from "lucide-react";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

/** Korte uitleg bij de twee verloftypes die vaak door elkaar gehaald worden. */
export function TypeHelp() {
  return (
    <Popover>
      <PopoverTrigger className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground">
        <CircleHelp aria-hidden="true" className="h-4 w-4" />
        Soc.verlof of zorgverlof?
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[min(24rem,calc(100vw-2rem))] space-y-3 text-sm"
      >
        <p className="font-display text-base font-semibold">
          Soc.verlof of zorgverlof?
        </p>
        <p>
          <strong>Zorgverlof</strong> is een specifiek, meestal betaald verlof
          om te zorgen voor een zieke of hulpbehoevende persoon, meestal met een
          attest. Bij de federale overheid kwam het in de plaats van het
          vroegere uitzonderlijk verlof wegens overmacht.
        </p>
        <p>
          <strong>Soc.verlof</strong> (ook verlof om dwingende redenen of
          familiaal verlof) is een bredere regeling voor onvoorziene
          noodsituaties, zoals een plotse ziekenhuisopname of schade aan je
          woning. In principe is het onbetaald.
        </p>
        <p className="text-xs text-muted-foreground">
          Geen van beide gaat van je verlofdagen af. Hoeveel dagen je hebt en of
          je betaald blijft, hangt af van je statuut: vraag het na bij de
          personeelsdienst.
        </p>
      </PopoverContent>
    </Popover>
  );
}
