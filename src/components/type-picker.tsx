import { Check, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";

export interface TypeGroup {
  label: string;
  types: readonly string[];
}

/**
 * Dagtype kiezen via een menu met submenu's per thema. Een tik op een thema opent de lijst ernaast
 * (op een gsm eronder of ernaast, afhankelijk van de plaats), een tik op een type kiest het.
 */
export function TypePicker({
  value,
  groups,
  orphan,
  onChange,
  className,
  "aria-label": ariaLabel = "Type",
}: {
  value: string;
  groups: TypeGroup[];
  /** Een bestaand type dat niet meer in de lijst staat; blijft zichtbaar zodat het niet stilletjes verdwijnt. */
  orphan?: string | null;
  onChange: (type: string) => void;
  className?: string;
  "aria-label"?: string;
}) {
  const mobile = useIsMobile();
  const [open, setOpen] = useState(false);
  // Op een gsm is er geen plaats voor een menu naast het menu: daar blader je door in hetzelfde vak.
  const [view, setView] = useState<string | null>(null);
  const group = groups.find((g) => g.label === view) ?? null;

  const tick = (t: string) => (value === t ? <Check aria-hidden="true" className="h-5 w-5 shrink-0" /> : null);
  const row = "justify-between gap-4 whitespace-normal py-3 text-base md:py-1.5 md:text-sm";

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setView(null);
      }}
    >
      <DropdownMenuTrigger
        aria-label={ariaLabel}
        className={cn("flex items-center justify-between gap-2 text-left", className)}
      >
        <span className="truncate">{value || "—"}</span>
        <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 opacity-60" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        collisionPadding={12}
        className="max-h-(--radix-dropdown-menu-content-available-height) w-[min(22rem,calc(100vw-1.5rem))] overflow-y-auto md:w-auto md:min-w-52"
      >
        {mobile && group ? (
          <>
            <DropdownMenuItem
              onSelect={(e) => {
                e.preventDefault();
                setView(null);
              }}
              className="gap-2 py-3 text-base font-semibold"
            >
              <ChevronLeft aria-hidden="true" className="h-5 w-5 shrink-0" />
              {group.label}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {group.types.map((t) => (
              <DropdownMenuItem key={t} onSelect={() => onChange(t)} className={row}>
                {t}
                {tick(t)}
              </DropdownMenuItem>
            ))}
          </>
        ) : (
          <>
            <DropdownMenuItem onSelect={() => onChange("")} className={row}>
              Gewone werkdag
              {tick("")}
            </DropdownMenuItem>
            {orphan ? (
              <DropdownMenuItem onSelect={() => onChange(orphan)} className={row}>
                {orphan}
                {tick(orphan)}
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuSeparator />
            {groups.map((g) =>
              mobile ? (
                <DropdownMenuItem
                  key={g.label}
                  onSelect={(e) => {
                    e.preventDefault();
                    setView(g.label);
                  }}
                  className={cn(row, g.types.includes(value) && "font-semibold")}
                >
                  {g.label}
                  <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0" />
                </DropdownMenuItem>
              ) : (
                <DropdownMenuSub key={g.label}>
                  <DropdownMenuSubTrigger className={cn(g.types.includes(value) && "font-semibold")}>
                    {g.label}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent collisionPadding={12} className="min-w-52">
                    {g.types.map((t) => (
                      <DropdownMenuItem key={t} onSelect={() => onChange(t)} className={row}>
                        {t}
                        {tick(t)}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              ),
            )}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
