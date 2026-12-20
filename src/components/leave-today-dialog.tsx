import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { isLeaveType } from "@/lib/calc";
import { useYearEntries } from "@/lib/data";
import { isoDate, isWeekendDate, seasonOf, type Season } from "@/lib/dates";

/** Foto in de zomer, een sneeuwlandschap in de winter (met zomerkleren zou een trolley in de sneeuw raar zijn). */
export const LEAVE_IMAGE: Record<Season, { src: string; alt: string }> = {
  zomer: {
    src: "/verlof-vandaag.jpg",
    alt: "Een collega met trolley en gsm komt het labo binnen terwijl twee collega's in witte labojas toekijken.",
  },
  winter: {
    src: "/verlof-vandaag-winter.svg",
    alt: "Een sneeuwman met zonnebril, muts en sjaal staat tussen de dennenbomen naast een rode trolley en een paar ski's.",
  },
};

function storageKey(day: string) {
  return `werktijd-verlof-vandaag-${day}`;
}

function wasShown(day: string): boolean {
  try {
    return localStorage.getItem(storageKey(day)) === "1";
  } catch {
    return false;
  }
}

/**
 * Staat er voor vandaag verlof ingepland en open je toch de app? Dan een knipoog.
 * Eén keer per dag per toestel; wegtikken is genoeg.
 */
export function LeaveTodayDialog({
  userId,
  now = new Date(),
}: {
  userId: string;
  now?: Date;
}) {
  const today = isoDate(now);
  const entries = useYearEntries(userId, now.getFullYear());
  const [closed, setClosed] = useState(() => wasShown(today));

  const entry = entries.data?.find((e) => e.date === today);
  const show =
    !closed && !isWeekendDate(today) && !!entry && isLeaveType(entry.type);
  if (!show) return null;

  const half = entry.type.includes("1/2");
  const image = LEAVE_IMAGE[seasonOf(now)];

  function close() {
    try {
      localStorage.setItem(storageKey(today), "1");
    } catch {
      // Zonder opslag komt de melding bij het herladen gewoon terug.
    }
    setClosed(true);
  }

  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent className="max-w-md overflow-hidden p-0">
        <img
          src={image.src}
          alt={image.alt}
          className="aspect-[4/3] w-full object-cover"
        />
        <div className="space-y-2 px-6 pb-6 text-center">
          <DialogTitle className="font-display text-3xl font-semibold">
            He, jij daar! Heb jij geen verlof vandaag?
          </DialogTitle>
          <DialogDescription>
            {half
              ? "Voor vandaag staat een halve dag verlof ingepland."
              : "Voor vandaag staat verlof ingepland."}{" "}
            Geniet ervan!
          </DialogDescription>
          <Button className="mt-2" onClick={close}>
            Oeps, ik ga al weg
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
