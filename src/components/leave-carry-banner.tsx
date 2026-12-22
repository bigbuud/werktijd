import { Link } from "@tanstack/react-router";
import { TreePalm, X } from "lucide-react";
import { useState } from "react";

import { isCarryOverSeason } from "@/lib/dates";

function storageKey(year: number) {
  return `werktijd-verlof-melding-${year}`;
}

function wasDismissed(year: number): boolean {
  try {
    return localStorage.getItem(storageKey(year)) === "1";
  } catch {
    return false;
  }
}

/**
 * Eind december: herinnering hoe je verlofdagen meeneemt naar volgend jaar.
 * Er is geen aparte overdracht voor verlof; je telt ze op bij "Verlofdagen per jaar".
 * Het spaarpotje (2 of 3 dagen per jaar, onbeperkt op te sparen) houdt de app ook niet bij.
 */
export function LeaveCarryBanner({
  leaveLeft,
  now,
}: {
  leaveLeft: number;
  now: Date;
}) {
  const year = now.getFullYear();
  const [hidden, setHidden] = useState(() => wasDismissed(year));
  if (!isCarryOverSeason(now) || hidden) return null;

  function dismiss() {
    try {
      localStorage.setItem(storageKey(year), "1");
    } catch {
      // Zonder opslag komt de melding gewoon terug bij het herladen.
    }
    setHidden(true);
  }

  const left = Math.round(leaveLeft * 2) / 2;
  const leftText = String(left).replace(".", ",");

  return (
    <section
      aria-label="Verlof meenemen naar volgend jaar"
      className="relative rounded-3xl bg-sky p-4 pr-12 text-foreground md:p-5 md:pr-14"
    >
      <div className="flex items-start gap-3">
        <TreePalm className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <div className="space-y-1.5 text-sm">
          <h2 className="text-base font-bold">
            Verlof meenemen naar {year + 1}?
          </h2>
          <p>
            {left > 0
              ? `Je hebt dit jaar nog ${leftText} verlofdagen over. `
              : "Je hebt dit jaar geen verlofdagen meer over. "}
            Elk jaar kan je een deel van je overschot meenemen naar het volgend
            jaar (volgens de regels van je werk). Daarnaast gaan er automatisch
            2 of 3 dagen, als je er over hebt, naar een apart spaarpotje. Dat
            potje kan onbeperkt aangroeien en gebruik je later. De app houdt de
            overdracht en het spaarpotje niet apart bij.
          </p>
          <p>
            Wil je dagen meenemen, tel ze dan vanaf <strong>1 januari</strong>{" "}
            op bij{" "}
            <Link
              to="/instellingen"
              className="font-semibold underline underline-offset-2"
            >
              Instellingen
            </Link>{" "}
            → <em>Verlofdagen per jaar</em>. Voorbeeld: heb je normaal 26 dagen
            en neem je 19 mee, zet dan 45. Pas het pas op 1 januari aan, want de
            instelling geldt voor elk jaar dat je bekijkt.
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Melding sluiten"
        className="absolute right-3 top-3 rounded-full p-2 hover:bg-foreground/10"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </section>
  );
}
