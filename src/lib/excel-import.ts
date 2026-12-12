import { ALL_TYPES } from "./calc";

/** Eén dag uit het Excel-werkboek, in de vorm die de app bewaart. */
export interface ImportEntry {
  date: string;
  time_in: string | null;
  time_out: string | null;
  type: string;
  comment: string;
  bike: boolean;
}

export interface ImportResult {
  year: number;
  entries: ImportEntry[];
  /** Dingen die niet (volledig) overgenomen zijn, om te tonen in het overzicht. */
  warnings: string[];
  /** "Overdracht vorig jaar" (in minuten, kan negatief zijn) als die in het blad staat. */
  carryOverMinutes: number | null;
  /** Kilometers thuis-werk (enkel), als die in het blad staan. */
  bikeKmOneWay: number | null;
}

const pad = (n: number) => String(n).padStart(2, "0");

function isDate(v: unknown): v is Date {
  return v instanceof Date && !Number.isNaN(v.getTime());
}

function utcMidnight(d: Date): number {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/** "07:08" → minuten sinds middernacht; accepteert tijdcellen (Date), Excel-fracties en tekst. */
function toMinutes(v: unknown, base: number): number | null {
  if (isDate(v)) {
    const m = Math.round((v.getTime() - base) / 60_000);
    return m >= 0 && m < 1440 ? m : null;
  }
  if (typeof v === "number" && v >= 0 && v < 1) return Math.round(v * 1440);
  if (typeof v === "string") {
    const m = /^(\d{1,2}):(\d{2})/.exec(v.trim());
    if (m) {
      const total = Number(m[1]) * 60 + Number(m[2]);
      return total < 1440 ? total : null;
    }
  }
  return null;
}

const hhmm = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;

function normalizeType(v: unknown): string {
  return String(v ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function truthy(v: unknown): boolean {
  if (v === true) return true;
  if (typeof v === "number") return v === 1;
  if (typeof v === "string") return /^(ja|j|x|1|true|waar|yes|y|✓|✔|fiets)$/i.test(v.trim());
  return false;
}

/**
 * Leest één jaarblad van het Excel-werkboek (rijen zoals read-excel-file ze geeft).
 * Kolommen vanaf de koprij "IN": A datum, B in, C uit, F type, G opmerking, H met de fiets.
 */
export function parseSheetRows(rows: unknown[][], year = 2026): ImportResult {
  const warnings: string[] = [];
  const cell = (r: unknown[] | undefined, i: number) => (r ? r[i] : undefined);

  // De koprij ("IN" in kolom B) zoeken; de gegevens staan eronder.
  let head = rows.findIndex((r) => String(cell(r, 1) ?? "").trim().toLowerCase() === "in");
  if (head < 0) head = 7;

  // Excel-bestanden gebruiken een van twee datumstelsels; de basis van de tijdcellen volgt uit de eerste tijd.
  let base = Date.UTC(1904, 0, 1);
  outer: for (let i = head + 1; i < rows.length; i++) {
    for (const c of [1, 2]) {
      const v = cell(rows[i], c);
      if (isDate(v)) {
        base = utcMidnight(v);
        break outer;
      }
    }
  }

  const entries: ImportEntry[] = [];
  const seen = new Set<string>();
  for (let i = head + 1; i < rows.length; i++) {
    const r = rows[i];
    const a = cell(r, 0);
    if (!isDate(a) || a.getUTCFullYear() !== year) continue;
    const date = `${a.getUTCFullYear()}-${pad(a.getUTCMonth() + 1)}-${pad(a.getUTCDate())}`;
    if (seen.has(date)) {
      warnings.push(`${date}: komt twee keer voor, de eerste rij is gebruikt.`);
      continue;
    }

    const tin = toMinutes(cell(r, 1), base);
    const tout = toMinutes(cell(r, 2), base);
    let type = normalizeType(cell(r, 5));
    const comment = String(cell(r, 6) ?? "").trim().slice(0, 500);
    const bike = truthy(cell(r, 7));

    if (type && !ALL_TYPES.includes(type)) {
      warnings.push(`${date}: type "${type}" bestaat niet in de app en is weggelaten.`);
      type = "";
    }
    if (tin === null && tout === null && !type && !comment && !bike) continue; // lege dag
    seen.add(date);
    entries.push({
      date,
      time_in: tin === null ? null : hhmm(tin),
      time_out: tout === null ? null : hhmm(tout),
      type,
      comment,
      bike,
    });
  }

  // Overdracht en kilometers staan op de rij "Overdracht vorig jaar" boven de dagen.
  let carryOverMinutes: number | null = null;
  let bikeKmOneWay: number | null = null;
  const carryRow = rows.find((r) => /^overdracht/i.test(String(cell(r, 0) ?? "").trim()));
  if (carryRow) {
    const d = cell(carryRow, 3);
    if (isDate(d)) carryOverMinutes = Math.round((d.getTime() - base) / 60_000);
    else if (typeof d === "number") carryOverMinutes = Math.round(d * 1440);
    const km = cell(carryRow, 7);
    if (typeof km === "number" && km >= 0 && km <= 500) bikeKmOneWay = km;
  }

  entries.sort((x, y) => x.date.localeCompare(y.date));
  return { year, entries, warnings, carryOverMinutes, bikeKmOneWay };
}

/** Leest het werkboek in de browser en geeft het resultaat voor het gevraagde jaar. */
export async function readWorkbook(file: File, year = 2026): Promise<ImportResult> {
  const { default: readXlsxFile } = await import("read-excel-file/browser");
  const sheets = (await readXlsxFile(file)) as unknown as {
    sheet: string;
    data: unknown[][];
  }[];
  const sheet = sheets.find((s) => s.sheet.trim() === String(year));
  if (!sheet) {
    throw new Error(`Geen blad "${year}" gevonden in dit bestand.`);
  }
  return parseSheetRows(sheet.data, year);
}
