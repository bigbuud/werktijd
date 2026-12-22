import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";

/** Onthoudt per toestel dat de vraag al gesteld is. */
const KEY = "wt:installatie-gevraagd";

type InstallEvent = Event & { prompt: () => Promise<void> };

// Chrome en Edge sturen dit event soms al vóór de eerste weergave, daarom hier meteen opvangen.
let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallEvent;
    listeners.forEach((l) => l());
  });
}

const asked = () => {
  try {
    return window.localStorage.getItem(KEY) === "ja";
  } catch {
    return false;
  }
};

const remember = () => {
  try {
    window.localStorage.setItem(KEY, "ja");
  } catch {
    /* opslag geblokkeerd: dan komt de vraag later opnieuw */
  }
};

export function InstallPrompt() {
  const [mode, setMode] = useState<"knop" | "ios" | "mac" | null>(null);

  useEffect(() => {
    // Al als app geopend, of al eerder gevraagd: niets tonen.
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone || asked()) return;

    // Safari kent geen installatieknop: daar leggen we uit hoe het met de hand gaat.
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    const mac = !ios && /Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg|Firefox/.test(ua);
    if (ios) setMode("ios");
    else if (mac) setMode("mac");

    const show = () => {
      if (deferred && !asked()) setMode("knop");
    };
    show();
    listeners.add(show);
    const done = () => {
      remember();
      setMode(null);
    };
    window.addEventListener("appinstalled", done);
    return () => {
      listeners.delete(show);
      window.removeEventListener("appinstalled", done);
    };
  }, []);

  if (!mode) return null;

  function close() {
    remember();
    setMode(null);
  }

  async function install() {
    const e = deferred;
    deferred = null;
    close();
    await e?.prompt();
  }

  return (
    <div
      role="dialog"
      aria-labelledby="install-titel"
      className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-sm space-y-3 rounded-2xl border-2 border-border bg-card p-4 text-card-foreground shadow-lg"
    >
      <h2 id="install-titel" className="font-display text-lg">
        Werktijd installeren?
      </h2>
      <p className="text-sm text-muted-foreground">
        {mode === "knop"
          ? "Zet Werktijd als app op je toestel, dan open je hem met één tik."
          : mode === "ios"
            ? "Tik op de deelknop van je browser en kies “Zet op beginscherm”."
            : "Klik in Safari op de deelknop en kies “Voeg toe aan Dock”."}
      </p>
      <div className="flex justify-end gap-2">
        <Button variant="outline" size="sm" onClick={close}>
          {mode === "knop" ? "Niet nu" : "Begrepen"}
        </Button>
        {mode === "knop" ? (
          <Button size="sm" onClick={() => void install()}>
            Installeren
          </Button>
        ) : null}
      </div>
    </div>
  );
}
