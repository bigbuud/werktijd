import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  RULE_KIND_LABELS,
  RULE_KINDS,
  RULE_PART_LABELS,
  RULE_PARTS,
  WEEKDAY_NAMES,
  describeRule,
  rulesOverlap,
} from "@/lib/schedule";
import type { RuleKind, RulePart, ScheduleRule } from "@/lib/types";
import {
  deleteScheduleRuleFn,
  saveScheduleRuleFn,
} from "@/server/api.functions";

interface Draft {
  id?: string;
  kind: RuleKind;
  part: RulePart;
  weekdays: number[];
  from: string;
  to: string;
}

const emptyDraft = (): Draft => ({
  kind: "deeltijdse prestaties",
  part: "voormiddag",
  weekdays: [],
  from: "",
  to: "",
});

const selectCls =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";

/**
 * Terugkerende deeltijdse regels, bv. "elke woensdag deeltijds werken (ouderschapsverlof) van 1 januari tot
 * 30 juni" of "elke dag in de voormiddag deeltijdse prestaties na ziekte". De regel vult de dagen vanzelf in;
 * een dag die je zelf invult of waarop je prikt, blijft zoals jij hem bewaarde.
 */
export function ScheduleRulesSection({
  userId,
  rules,
}: {
  userId: string;
  rules: ScheduleRule[];
}) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = () => qc.invalidateQueries({ queryKey: ["profile", userId] });

  function toggleDay(d: number) {
    setDraft((x) =>
      x
        ? {
            ...x,
            weekdays: x.weekdays.includes(d)
              ? x.weekdays.filter((n) => n !== d)
              : [...x.weekdays, d],
          }
        : x,
    );
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!draft) return;
    if (draft.weekdays.length === 0)
      return void toast.error("Kies minstens één dag van de week");
    if (!draft.from)
      return void toast.error("Vul in vanaf wanneer de regel geldt");
    if (draft.to && draft.to < draft.from)
      return void toast.error("De einddatum ligt voor de begindatum");
    const candidate = {
      weekdays: draft.weekdays,
      date_from: draft.from,
      date_to: draft.to || null,
    };
    const clash = rules.find(
      (r) => r.id !== draft.id && rulesOverlap(r, candidate),
    );
    if (clash) {
      return void toast.error(
        `Overlapt met een andere regel: ${describeRule(clash)}`,
      );
    }
    setBusy(true);
    try {
      await saveScheduleRuleFn({
        data: {
          ...(draft.id ? { id: draft.id } : {}),
          kind: draft.kind,
          part: draft.part,
          weekdays: draft.weekdays,
          date_from: draft.from,
          date_to: draft.to || null,
        },
      });
      toast.success("Regel bewaard");
      setDraft(null);
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bewaren mislukt");
    } finally {
      setBusy(false);
    }
  }

  async function remove(r: ScheduleRule) {
    if (
      !window.confirm(
        `Deze regel verwijderen?\n${describeRule(r)}\n\nDagen die je zelf bewaarde blijven staan.`,
      )
    )
      return;
    setBusy(true);
    try {
      await deleteScheduleRuleFn({ data: { id: r.id } });
      toast.success("Regel verwijderd");
      if (draft?.id === r.id) setDraft(null);
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Verwijderen mislukt");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 border-t pt-6" aria-labelledby="regels-titel">
      <h2 id="regels-titel" className="text-lg font-semibold">
        Deeltijdse regels
      </h2>
      <p className="text-sm text-muted-foreground">
        Werk je een tijd deeltijds, bv. na ziekte of met ouderschapsverlof? Stel
        het hier één keer in en de dagen worden vanzelf ingevuld. Vul je een dag
        zelf in of prik je, dan geldt wat jij invulde. Zo'n dag telt als een
        halve of hele dagnorm gepresteerd en gaat niet van je verlof of recup
        af.
      </p>

      {rules.length === 0 && !draft ? (
        <p className="text-sm text-muted-foreground">
          Je hebt nog geen regels.
        </p>
      ) : null}

      <ul className="space-y-2">
        {rules.map((r) => (
          <li
            key={r.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 bg-card p-3"
          >
            <div className="min-w-0 text-sm">
              <p className="font-semibold">{RULE_KIND_LABELS[r.kind]}</p>
              <p className="text-muted-foreground">{describeRule(r)}</p>
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() =>
                  setDraft({
                    id: r.id,
                    kind: r.kind,
                    part: r.part,
                    weekdays: r.weekdays,
                    from: r.date_from,
                    to: r.date_to ?? "",
                  })
                }
              >
                Wijzig
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => void remove(r)}
              >
                Verwijder
              </Button>
            </div>
          </li>
        ))}
      </ul>

      {draft ? (
        <form onSubmit={save} className="space-y-4 rounded-2xl border-2 p-4">
          <h3 className="text-sm font-semibold">
            {draft.id ? "Regel wijzigen" : "Nieuwe regel"}
          </h3>

          <div className="space-y-1.5">
            <Label htmlFor="regel-soort">Soort</Label>
            <select
              id="regel-soort"
              className={selectCls}
              value={draft.kind}
              onChange={(e) =>
                setDraft({ ...draft, kind: e.target.value as RuleKind })
              }
            >
              {RULE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {RULE_KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </div>

          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium leading-none">
              Op welke dagen
            </legend>
            <div className="flex flex-wrap gap-2 pt-1">
              {WEEKDAY_NAMES.map((name, i) => {
                const d = i + 1;
                const on = draft.weekdays.includes(d);
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleDay(d)}
                    className={`h-9 rounded-full border-2 px-3 text-sm font-semibold capitalize transition-colors ${
                      on
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-input bg-background hover:bg-secondary"
                    }`}
                  >
                    {name.slice(0, 2)}
                    <span className="sr-only">{name.slice(2)}</span>
                  </button>
                );
              })}
              <button
                type="button"
                className="h-9 rounded-full px-3 text-xs font-semibold text-muted-foreground hover:text-foreground"
                onClick={() =>
                  setDraft({
                    ...draft,
                    weekdays:
                      draft.weekdays.length === 5 ? [] : [1, 2, 3, 4, 5],
                  })
                }
              >
                {draft.weekdays.length === 5 ? "Geen" : "Alle werkdagen"}
              </button>
            </div>
          </fieldset>

          <div className="space-y-1.5">
            <Label htmlFor="regel-deel">Deel van de dag</Label>
            <select
              id="regel-deel"
              className={selectCls}
              value={draft.part}
              onChange={(e) =>
                setDraft({ ...draft, part: e.target.value as RulePart })
              }
            >
              {RULE_PARTS.map((p) => (
                <option key={p} value={p}>
                  {RULE_PART_LABELS[p]}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="regel-van">Van</Label>
              <Input
                id="regel-van"
                type="date"
                value={draft.from}
                onChange={(e) => setDraft({ ...draft, from: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="regel-tot">Tot (mag leeg)</Label>
              <Input
                id="regel-tot"
                type="date"
                value={draft.to}
                onChange={(e) => setDraft({ ...draft, to: e.target.value })}
              />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Laat "Tot" leeg als het blijft doorlopen; stop de regel later door
            een einddatum in te vullen.
          </p>

          <div className="flex gap-2">
            <Button type="submit" disabled={busy}>
              Bewaren
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setDraft(null)}
            >
              Annuleren
            </Button>
          </div>
        </form>
      ) : (
        <Button
          type="button"
          variant="outline"
          onClick={() => setDraft(emptyDraft())}
        >
          Regel toevoegen
        </Button>
      )}
    </section>
  );
}
