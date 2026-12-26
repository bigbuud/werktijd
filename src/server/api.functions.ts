import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, getRequestIP } from "@tanstack/react-start/server";
import QRCode from "qrcode";
import { z } from "zod";

import { ALL_TYPES } from "../lib/calc";
import { passwordProblem } from "../lib/password";
import { rulesOverlap } from "../lib/schedule";
import type {
  AdminUserRow,
  EntryRow,
  ProfileData,
  ScheduleRule,
  SessionInfo,
} from "../lib/types";
import {
  base32Encode,
  decryptText,
  encryptText,
  getDummyHash,
  hashPassword,
  randomToken,
  sha256Hex,
  newTotpSecret,
  otpauthUri,
  verifyPassword,
  verifyTotp,
} from "./crypto.server";
import { UserError } from "./errors";
import { db } from "./db.server";
import { assertNotLimited, clearFailures, recordFailure } from "./ratelimit.server";
import {
  createSession,
  currentSession,
  destroySession,
  markAal2,
  requireAal2,
  requireAdmin,
  requireSession,
} from "./session.server";
import { forwardedIp } from "./security";
import { tervurenWeather } from "./weather.server";

const email = z.string().trim().toLowerCase().email().max(200);
const password = z
  .string()
  .max(200)
  .superRefine((pw, ctx) => {
    const problem = passwordProblem(pw);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const timeStr = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/)
  .nullable();

function clientIp(): string {
  const fwd = forwardedIp(
    getRequestHeader("x-forwarded-for"),
    Number(process.env["TRUSTED_PROXIES"]) || 1,
  );
  return fwd || getRequestIP() || "onbekend";
}

// ---- sessie ----

export const getSessionFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<SessionInfo | null> => {
    const s = await currentSession();
    return s ? { user: s.user, aal2: s.aal2 } : null;
  },
);

/** Met ALLOW_REGISTRATION=true kan iedereen zelf een account maken, anders enkel op uitnodiging. */
const openRegistration = () => process.env["ALLOW_REGISTRATION"] === "true";

/** Zonder uitnodiging registreren kan als dat openstaat, of zolang er nog geen account is. */
export const signupStateFn = createServerFn({ method: "GET" }).handler(async () => {
  const sql = await db();
  const [row] = await sql<{ n: number }[]>`select count(*)::int as n from users`;
  return { open: openRegistration() || (row?.n ?? 0) === 0 };
});

const INVITE_INVALID = "Deze uitnodiging is ongeldig of verlopen. Vraag de beheerder om een nieuwe link.";

/** Account aanmaken: vrij als registratie openstaat, anders enkel met een eenmalige uitnodiging. */
export const registerFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      email,
      password,
      name: z.string().trim().min(1).max(100),
      invite: z.string().max(200).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const key = `invite:${clientIp()}`;
    assertNotLimited(key);
    const sql = await db();
    const hash = await hashPassword(data.password);
    try {
      const id = await sql.begin(async (tx) => {
        // Gelijktijdige registraties wachten op elkaar, zodat er maar één "eerste account" kan zijn.
        await tx`lock table users in share row exclusive mode`;
        const [count] = await tx<{ n: number }[]>`select count(*)::int as n from users`;
        const first = (count?.n ?? 0) === 0;
        if (!first && !openRegistration()) {
          const used = await tx`
            delete from invites where token_hash = ${sha256Hex(data.invite ?? "")} and expires_at > now()
            returning token_hash
          `;
          if (used.length === 0) return null;
        }
        const [row] = await tx<{ id: string }[]>`
          insert into users (email, password_hash, display_name, role)
          values (${data.email}, ${hash}, ${data.name}, ${first ? "admin" : "user"})
          returning id
        `;
        if (!row) throw new UserError("Account aanmaken mislukt.");
        return row.id;
      });
      if (!id) {
        recordFailure(key);
        throw new UserError(INVITE_INVALID);
      }
      await createSession(id, true);
      return { ok: true as const };
    } catch (err) {
      // De transactie is teruggedraaid, dus de uitnodiging blijft bruikbaar.
      if (err && typeof err === "object" && "code" in err && err.code === "23505") {
        throw new UserError("Er bestaat al een account met dit e-mailadres.");
      }
      throw err;
    }
  });

export const loginFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ email, password: z.string().min(1).max(200) }))
  .handler(async ({ data }) => {
    const keys = [`mail:${data.email}`, `ip:${clientIp()}`];
    for (const k of keys) assertNotLimited(k);
    const sql = await db();
    const [user] = await sql<{ id: string; password_hash: string; totp_confirmed: boolean }[]>`
      select id, password_hash, totp_confirmed from users where email = ${data.email}
    `;
    // Ook bij een onbekend adres een hash berekenen, zodat de tijd niets verraadt.
    const ok = await verifyPassword(data.password, user?.password_hash ?? (await getDummyHash()));
    if (!user || !ok) {
      for (const k of keys) recordFailure(k);
      throw new UserError("E-mailadres of wachtwoord klopt niet.");
    }
    clearFailures(keys[0]!);
    await createSession(user.id, !user.totp_confirmed);
    return { ok: true as const, needs2fa: user.totp_confirmed };
  });

export const logoutFn = createServerFn({ method: "POST" }).handler(async () => {
  await destroySession();
  return { ok: true as const };
});

// ---- 2FA (optioneel, eigen keuze van elke gebruiker) ----

/** Start het aanzetten van 2FA: maakt een nieuwe sleutel, nog niet actief tot de eerste code klopt. */
export const startTotpSetupFn = createServerFn({ method: "POST" }).handler(async () => {
  const s = await requireAal2();
  if (s.user.totpConfirmed) throw new UserError("2FA staat al aan.");
  const sql = await db();
  const secret = newTotpSecret();
  await sql`update users set totp_secret_enc = ${encryptText(secret.toString("base64"))} where id = ${s.user.id}`;
  const uri = otpauthUri(s.user.email, secret);
  return {
    qr: await QRCode.toDataURL(uri, { margin: 1, width: 240 }),
    secret: base32Encode(secret),
  };
});

/** Controleert een code van de gebruiker en geeft true als die klopt (en nog niet gebruikt was). */
async function checkTotpCode(userId: string, code: string): Promise<boolean> {
  const key = `totp:${userId}`;
  assertNotLimited(key);
  const sql = await db();
  const [row] = await sql<{ totp_secret_enc: string | null; last_totp_step: string | null }[]>`
    select totp_secret_enc, last_totp_step from users where id = ${userId}
  `;
  if (!row?.totp_secret_enc) throw new UserError("2FA is nog niet gestart.");
  const secret = Buffer.from(decryptText(row.totp_secret_enc), "base64");
  const last = row.last_totp_step === null ? null : Number(row.last_totp_step);
  const step = verifyTotp(secret, code, last);
  if (step === null) {
    recordFailure(key);
    return false;
  }
  // Atomair: dezelfde stap kan nooit twee keer slagen.
  const updated = await sql`
    update users set last_totp_step = ${step}
    where id = ${userId} and (last_totp_step is null or last_totp_step < ${step})
    returning id
  `;
  if (updated.length === 0) return false;
  clearFailures(key);
  return true;
}

const WRONG_CODE = "Code onjuist of al gebruikt. Wacht op een nieuwe code en probeer opnieuw.";

/**
 * Twee gebruiken: (1) bij het inloggen van wie 2FA aan heeft (sessie nog niet bevestigd), en
 * (2) om 2FA aan te zetten (sessie is dan al bevestigd, 2FA nog niet actief).
 */
export const verifyTotpFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ code: z.string().regex(/^\d{6}$/) }))
  .handler(async ({ data }) => {
    const s = await requireSession();
    if (s.aal2 && s.user.totpConfirmed) throw new UserError("2FA staat al aan.");
    if (!(await checkTotpCode(s.user.id, data.code))) throw new UserError(WRONG_CODE);
    const sql = await db();
    await sql`update users set totp_confirmed = true where id = ${s.user.id}`;
    await markAal2(s.sessionId);
    return { ok: true as const };
  });

/** 2FA uitzetten: wachtwoord én een huidige code zijn nodig. */
export const disableTotpFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ password: z.string().min(1).max(200), code: z.string().regex(/^\d{6}$/) }))
  .handler(async ({ data }) => {
    const s = await requireAal2();
    if (!s.user.totpConfirmed) throw new UserError("2FA staat niet aan.");
    const sql = await db();
    const [row] = await sql<{ password_hash: string }[]>`select password_hash from users where id = ${s.user.id}`;
    if (!row || !(await verifyPassword(data.password, row.password_hash))) {
      throw new UserError("Wachtwoord klopt niet.");
    }
    if (!(await checkTotpCode(s.user.id, data.code))) throw new UserError(WRONG_CODE);
    await sql`
      update users set totp_secret_enc = null, totp_confirmed = false, last_totp_step = null
      where id = ${s.user.id}
    `;
    return { ok: true as const };
  });

// ---- account ----

export const changePasswordFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ current: z.string().min(1).max(200), next: password }))
  .handler(async ({ data }) => {
    const s = await requireAal2();
    const sql = await db();
    const [row] = await sql<{ password_hash: string }[]>`select password_hash from users where id = ${s.user.id}`;
    if (!row || !(await verifyPassword(data.current, row.password_hash))) {
      throw new UserError("Huidig wachtwoord klopt niet.");
    }
    await sql`update users set password_hash = ${await hashPassword(data.next)} where id = ${s.user.id}`;
    // Alle andere sessies afmelden.
    await sql`delete from sessions where user_id = ${s.user.id} and id <> ${s.sessionId}`;
    return { ok: true as const };
  });

export const deleteOwnAccountFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ password: z.string().min(1).max(200) }))
  .handler(async ({ data }) => {
    const s = await requireAal2();
    const sql = await db();
    const [row] = await sql<{ password_hash: string }[]>`select password_hash from users where id = ${s.user.id}`;
    if (!row || !(await verifyPassword(data.password, row.password_hash))) {
      throw new UserError("Wachtwoord klopt niet.");
    }
    if (s.user.role === "admin") {
      const [row] = await sql<{ n: number }[]>`select count(*)::int as n from users where role = 'admin'`;
      if ((row?.n ?? 0) <= 1) throw new UserError("Je bent de enige beheerder en kunt je account niet verwijderen.");
    }
    await sql`delete from users where id = ${s.user.id}`;
    await destroySession();
    return { ok: true as const };
  });

// ---- profiel ----

export const getProfileFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<ProfileData> => {
    const s = await requireAal2();
    const sql = await db();
    const [u] = await sql<
      {
        display_name: string;
        email: string;
        daily_minutes: number;
        leave_days: string;
        recup_days: string;
        carry_over_minutes: number;
        bike_km_one_way: string;
        bike_rate: string;
      }[]
    >`select * from users where id = ${s.user.id}`;
    if (!u) throw new UserError("Account niet gevonden.");
    const scheduleRules = await loadRules(sql, s.user.id);
    return {
      displayName: u.display_name,
      email: u.email,
      dailyMinutes: Number(u.daily_minutes),
      leaveDays: Number(u.leave_days),
      recupDays: Number(u.recup_days),
      carryOverMinutes: Number(u.carry_over_minutes),
      bikeKmOneWay: Number(u.bike_km_one_way),
      bikeRate: Number(u.bike_rate),
      scheduleRules,
    };
  },
);

// ---- deeltijdse regels ----

type Sql = Awaited<ReturnType<typeof db>>;

async function loadRules(sql: Sql, userId: string): Promise<ScheduleRule[]> {
  const rows = await sql<
    {
      id: string;
      kind: ScheduleRule["kind"];
      part: ScheduleRule["part"];
      weekdays: number[];
      date_from: string;
      date_to: string | null;
    }[]
  >`
    select id, kind, part, weekdays, date_from::text as date_from, date_to::text as date_to
    from schedule_rules where user_id = ${userId} order by date_from, created_at
  `;
  return rows.map((r) => ({
    ...r,
    weekdays: [...r.weekdays].map(Number).sort((a, b) => a - b),
  }));
}

const ruleInput = z
  .object({
    id: z.string().uuid().optional(),
    kind: z.enum(["deeltijdse prestaties", "deeltijdswerken"]),
    part: z.enum(["dag", "voormiddag", "namiddag"]),
    weekdays: z
      .array(z.number().int().min(1).max(5))
      .min(1)
      .max(5)
      .refine((d) => new Set(d).size === d.length, "Een dag maar één keer"),
    date_from: dateStr,
    date_to: dateStr.nullable(),
  })
  .refine((r) => r.date_to === null || r.date_to >= r.date_from, {
    message: "De einddatum ligt voor de begindatum.",
  });

export const saveScheduleRuleFn = createServerFn({ method: "POST" })
  .inputValidator(ruleInput)
  .handler(async ({ data }) => {
    const s = await requireAal2();
    const sql = await db();
    const weekdays = [...data.weekdays].sort((a, b) => a - b);
    // Twee regels mogen niet op dezelfde dag tegelijk gelden: dan is niet duidelijk welke telt.
    const others = (await loadRules(sql, s.user.id)).filter(
      (r) => r.id !== data.id,
    );
    const candidate = {
      weekdays,
      date_from: data.date_from,
      date_to: data.date_to,
    };
    if (others.some((o) => rulesOverlap(o, candidate))) {
      throw new UserError(
        "Deze regel overlapt met een andere regel op dezelfde dag.",
      );
    }
    if (data.id) {
      const rows = await sql`
        update schedule_rules set kind = ${data.kind}, part = ${data.part}, weekdays = ${weekdays},
          date_from = ${data.date_from}::date, date_to = ${data.date_to}::date
        where id = ${data.id} and user_id = ${s.user.id}
        returning 1
      `;
      if (rows.length === 0) throw new UserError("Regel niet gevonden.");
    } else {
      const [{ n } = { n: 0 }] = await sql<{ n: number }[]>`
        select count(*)::int as n from schedule_rules where user_id = ${s.user.id}
      `;
      if (n >= 50) throw new UserError("Je kan maximaal 50 regels hebben.");
      await sql`
        insert into schedule_rules (user_id, kind, part, weekdays, date_from, date_to)
        values (${s.user.id}, ${data.kind}, ${data.part}, ${weekdays}, ${data.date_from}::date, ${data.date_to}::date)
      `;
    }
    return { ok: true as const };
  });

export const deleteScheduleRuleFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const s = await requireAal2();
    const sql = await db();
    await sql`delete from schedule_rules where id = ${data.id} and user_id = ${s.user.id}`;
    return { ok: true as const };
  });

export const updateProfileFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      displayName: z.string().trim().min(1).max(100),
      weekHours: z.union([z.literal(38), z.literal(40)]),
      leaveDays: z.number().min(0).max(100),
      /** Weglaten kan voor een oudere app-versie: dan blijft je bestaande aantal staan (nooit meer dan 12). */
      recupDays: z.number().min(0).max(12).optional(),
      carryOverMinutes: z.number().int().min(-100_000).max(100_000),
      bikeKmOneWay: z.number().min(0).max(500),
      bikeRate: z.number().min(0).max(5),
    }),
  )
  .handler(async ({ data }) => {
    const s = await requireAal2();
    const sql = await db();
    // 40-urenweek: 8u per dag en je recupdagen (standaard 12, nooit meer). 38-urenweek: 7u36 per dag, geen recup.
    const daily = data.weekHours === 40 ? 480 : 456;
    let recup = 0;
    if (data.weekHours === 40) {
      if (data.recupDays !== undefined) recup = data.recupDays;
      else {
        const [cur] = await sql<{ recup_days: string }[]>`
          select recup_days from users where id = ${s.user.id}
        `;
        const kept = Number(cur?.recup_days ?? 0);
        recup = kept > 0 ? Math.min(kept, 12) : 12;
      }
    }
    await sql`
      update users set
        display_name = ${data.displayName}, daily_minutes = ${daily}, recup_days = ${recup},
        leave_days = ${data.leaveDays}, carry_over_minutes = ${data.carryOverMinutes},
        bike_km_one_way = ${data.bikeKmOneWay}, bike_rate = ${data.bikeRate}
      where id = ${s.user.id}
    `;
    return { ok: true as const };
  });

// ---- dagen ----

export const getEntriesFn = createServerFn({ method: "GET" })
  .inputValidator(z.object({ year: z.number().int().min(2000).max(2100) }))
  .handler(async ({ data }): Promise<EntryRow[]> => {
    const s = await requireAal2();
    const sql = await db();
    return await sql<EntryRow[]>`
      select date::text as date, time_in::text as time_in, time_out::text as time_out,
             type, comment, bike
      from entries
      where user_id = ${s.user.id}
        and date >= ${`${data.year}-01-01`}::date and date <= ${`${data.year}-12-31`}::date
      order by date
    `;
  });

export const saveEntryFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      date: dateStr,
      time_in: timeStr,
      time_out: timeStr,
      type: z.string().refine((t) => ALL_TYPES.includes(t), "Onbekend type"),
      comment: z.string().max(500),
      bike: z.boolean(),
    }),
  )
  .handler(async ({ data }) => {
    const s = await requireAal2();
    const sql = await db();
    const empty = !data.time_in && !data.time_out && !data.type && !data.bike && !data.comment;
    if (empty) {
      await sql`delete from entries where user_id = ${s.user.id} and date = ${data.date}::date`;
      return { ok: true as const };
    }
    await sql`
      insert into entries (user_id, date, time_in, time_out, type, comment, bike)
      values (${s.user.id}, ${data.date}::date, ${data.time_in}, ${data.time_out},
              ${data.type}, ${data.comment}, ${data.bike})
      on conflict (user_id, date) do update set
        time_in = excluded.time_in, time_out = excluded.time_out, type = excluded.type,
        comment = excluded.comment, bike = excluded.bike
    `;
    return { ok: true as const };
  });

export const importEntriesFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      entries: z
        .array(
          z.object({
            date: dateStr.refine((d) => d.startsWith("2026-"), "Enkel 2026"),
            time_in: timeStr,
            time_out: timeStr,
            type: z.string().refine((t) => ALL_TYPES.includes(t), "Onbekend type"),
            comment: z.string().max(500),
            bike: z.boolean(),
          }),
        )
        .max(400),
      overwrite: z.boolean(),
      carryOverMinutes: z.number().int().min(-100_000).max(100_000).nullable(),
      bikeKmOneWay: z.number().min(0).max(500).nullable(),
    }),
  )
  .handler(async ({ data }) => {
    const s = await requireAal2();
    const sql = await db();
    let imported = 0;
    await sql.begin(async (tx) => {
      for (const e of data.entries) {
        const rows = data.overwrite
          ? await tx`
              insert into entries (user_id, date, time_in, time_out, type, comment, bike)
              values (${s.user.id}, ${e.date}::date, ${e.time_in}, ${e.time_out}, ${e.type}, ${e.comment}, ${e.bike})
              on conflict (user_id, date) do update set
                time_in = excluded.time_in, time_out = excluded.time_out, type = excluded.type,
                comment = excluded.comment, bike = excluded.bike
              returning 1`
          : await tx`
              insert into entries (user_id, date, time_in, time_out, type, comment, bike)
              values (${s.user.id}, ${e.date}::date, ${e.time_in}, ${e.time_out}, ${e.type}, ${e.comment}, ${e.bike})
              on conflict (user_id, date) do nothing
              returning 1`;
        imported += rows.length;
      }
      if (data.carryOverMinutes !== null) {
        await tx`update users set carry_over_minutes = ${data.carryOverMinutes} where id = ${s.user.id}`;
      }
      if (data.bikeKmOneWay !== null) {
        await tx`update users set bike_km_one_way = ${data.bikeKmOneWay} where id = ${s.user.id}`;
      }
    });
    return { ok: true as const, imported };
  });

export const exportEntriesFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<EntryRow[]> => {
    const s = await requireAal2();
    const sql = await db();
    return await sql<EntryRow[]>`
      select date::text as date, time_in::text as time_in, time_out::text as time_out,
             type, comment, bike
      from entries where user_id = ${s.user.id} order by date
    `;
  },
);

// ---- weer ----

export const weatherFn = createServerFn({ method: "GET" }).handler(async () => {
  await requireAal2();
  return await tervurenWeather();
});

// ---- beheer: enkel accounts, nooit uren ----

export const adminListUsersFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<AdminUserRow[]> => {
    await requireAdmin();
    const sql = await db();
    const rows = await sql<
      {
        id: string;
        email: string;
        display_name: string;
        role: "admin" | "user";
        totp_confirmed: boolean;
        created_at: Date;
      }[]
    >`select id, email, display_name, role, totp_confirmed, created_at from users order by display_name, email`;
    return rows.map((r) => ({
      id: r.id,
      email: r.email,
      displayName: r.display_name,
      role: r.role,
      totpConfirmed: r.totp_confirmed,
      createdAt: r.created_at.toISOString(),
    }));
  },
);

export const adminDeleteUserFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const s = await requireAdmin();
    if (data.id === s.user.id) throw new UserError("Gebruik 'Mijn account verwijderen' voor je eigen account.");
    const sql = await db();
    await sql`delete from users where id = ${data.id}`;
    return { ok: true as const };
  });

const INVITE_DAYS = 7;

/** Maakt een eenmalige uitnodigingslink die de beheerder zelf doorgeeft. */
export const adminCreateInviteFn = createServerFn({ method: "POST" }).handler(async () => {
  await requireAdmin();
  const sql = await db();
  const token = randomToken();
  await sql`delete from invites where expires_at < now()`;
  await sql`
    insert into invites (token_hash, expires_at)
    values (${sha256Hex(token)}, now() + ${INVITE_DAYS} * interval '1 day')
  `;
  return { token, days: INVITE_DAYS };
});

/** Maakt alle nog niet gebruikte uitnodigingen ongeldig. */
export const adminRevokeInvitesFn = createServerFn({ method: "POST" }).handler(async () => {
  await requireAdmin();
  const sql = await db();
  const rows = await sql`delete from invites returning token_hash`;
  return { count: rows.length };
});

const RESET_HOURS = 24;

/**
 * Maakt een eenmalige resetlink voor een collega die zijn wachtwoord vergeten is. De beheerder geeft
 * die link zelf door. Zet de collega 2FA aan, dan blijft de authenticator-code bij het inloggen nodig.
 */
export const adminCreateResetLinkFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const s = await requireAdmin();
    if (data.id === s.user.id) throw new UserError("Wijzig je eigen wachtwoord via Instellingen.");
    const sql = await db();
    const [u] = await sql<{ id: string }[]>`select id from users where id = ${data.id}`;
    if (!u) throw new UserError("Account niet gevonden.");
    const token = randomToken();
    await sql`delete from password_resets where user_id = ${data.id} or expires_at < now()`;
    await sql`
      insert into password_resets (token_hash, user_id, expires_at)
      values (${sha256Hex(token)}, ${data.id}, now() + ${RESET_HOURS} * interval '1 hour')
    `;
    return { token, hours: RESET_HOURS };
  });

/** Wachtwoord instellen met een resetlink (zonder in te loggen). Eenmalig bruikbaar. */
export const resetPasswordFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ token: z.string().min(20).max(200), password }))
  .handler(async ({ data }) => {
    const key = `reset:${clientIp()}`;
    assertNotLimited(key);
    const sql = await db();
    const hash = sha256Hex(data.token);
    const newHash = await hashPassword(data.password);
    const result = await sql.begin(async (tx) => {
      const [t] = await tx<{ user_id: string }[]>`
        delete from password_resets where token_hash = ${hash} and expires_at > now() returning user_id
      `;
      if (!t) return null;
      await tx`update users set password_hash = ${newHash}, must_change_password = false where id = ${t.user_id}`;
      await tx`delete from sessions where user_id = ${t.user_id}`;
      return t.user_id;
    });
    if (!result) {
      recordFailure(key);
      throw new UserError("Deze link is ongeldig of verlopen. Vraag de beheerder om een nieuwe.");
    }
    return { ok: true as const };
  });
