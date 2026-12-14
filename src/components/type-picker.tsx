import { Check, ChevronDown } from "lucide-react";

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
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={ariaLabel}
        className={cn("flex items-center justify-between gap-2 text-left", className)}
      >
        <span className="truncate">{value || "—"}</span>
        <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 opacity-60" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-52">
        <DropdownMenuItem onSelect={() => onChange("")} className="justify-between">
          Gewone werkdag
          {value === "" ? <Check aria-hidden="true" className="h-4 w-4" /> : null}
        </DropdownMenuItem>
        {orphan ? (
          <DropdownMenuItem onSelect={() => onChange(orphan)} className="justify-between">
            {orphan}
            {value === orphan ? <Check aria-hidden="true" className="h-4 w-4" /> : null}
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        {groups.map((g) => (
          <DropdownMenuSub key={g.label}>
            <DropdownMenuSubTrigger className={cn(g.types.includes(value) && "font-semibold")}>
              {g.label}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="min-w-52">
              {g.types.map((t) => (
                <DropdownMenuItem key={t} onSelect={() => onChange(t)} className="justify-between gap-4">
                  {t}
                  {value === t ? <Check aria-hidden="true" className="h-4 w-4" /> : null}
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
