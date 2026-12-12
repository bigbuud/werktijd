import { useEffect, useState } from "react";
import { toast } from "sonner";

import { parseTimeInput } from "@/lib/dates";

/**
 * Invulveld voor een uur. Gewone tekst met cijfertoetsenbord, zodat de telefoon geen klokje
 * toont: tik "730" of "1530". Met `suggest` verschijnt een knopje om het huidige uur in te vullen.
 */
export function TimeField({
  value,
  onCommit,
  className,
  suggest,
  label,
}: {
  value: string;
  onCommit: (v: string) => void;
  className: string;
  suggest?: string | undefined;
  label: string;
}) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);

  function commit() {
    const v = parseTimeInput(text);
    if (v === null) {
      toast.error("Geef een uur in zoals 7:30 of 1530.");
      setText(value);
      return;
    }
    setText(v);
    onCommit(v);
  }

  const showSuggest = Boolean(suggest) && value === "" && text === "";

  return (
    <div className="relative">
      <input
        type="text"
        inputMode="numeric"
        enterKeyHint="done"
        autoComplete="off"
        placeholder="uu:mm"
        aria-label={label}
        className={`${className} ${showSuggest ? "pr-[4.5rem]" : ""}`}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
      {showSuggest ? (
        <button
          type="button"
          // mousedown/touchstart niet laten blurren, anders valt de knop weg voor de klik aankomt
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setText(suggest!);
            onCommit(suggest!);
          }}
          aria-label={`${label}: huidige uur invullen (${suggest})`}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full bg-sun px-2 py-1 text-[11px] font-bold leading-none text-sun-foreground transition-transform active:scale-95"
        >
          nu {suggest}
        </button>
      ) : null}
    </div>
  );
}
