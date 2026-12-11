import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, getRequestIP } from "@tanstack/react-start/server";
import QRCode from "qrcode";
import { z } from "zod";

import { ALL_TYPES } from "../lib/calc";
import type { AdminUserRow, EntryRow, ProfileData, SessionInfo } from "../lib/types";
import {
  base32Encode,
  decryptText,
  encryptText,
  getDummyHash,
  hashPassword,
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

const email = z.string().trim().toLowerCase().email().max(200);
const password = z.string().min(10, "Minstens 10 tekens").max(200);
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const timeStr = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/)
  .nullable();

function clientIp(): string {
  const fwd = getRequestHeader("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || getRequestIP() || "onbekend";
}

// ---- sessie ----

export const getSessionFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<SessionInfo | null> => {
    const s = await currentSession();
    return s ? { user: s.user, aal2: s.aal2 } : null;
  },
);

export const registerFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ email, password, name: z.string().trim().min(1).max(100) }))
  .handler(async ({ data }) => {
    if (process.env["ALLOW_REGISTRATION"] === "false") {
      // Uitzondering: het allereerste account (de beheerder) mag altijd.
      const sql = await db();
      const [row] = await sql<{ n: number }[]>`select count(*)::int as n from users`;
      if ((row?.n ?? 0) > 0) throw new UserError("Registreren is uitgeschakeld.");
    }
    const sql = await db();
    const hash = await hashPassword(data.password);
    try {
      const [row] = await sql<{ id: string }[]>`
        insert into users (email, password_hash, display_name, role)
        values (
          ${data.email}, ${hash}, ${data.name},
          case when exists (select 1 from users) then 'user' else 'admin' end
        )
        returning id
      `;
      if (!row) throw new UserError("Account aanmaken mislukt.");
      await createSession(row.id);
      return { ok: true as const };
    } catch (err) {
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
    const [user] = await sql<{ id: string; password_hash: string }[]>`
      select id, password_hash from users where email = ${data.email}
    `;
    // Ook bij een onbekend adres een hash berekenen, zodat de tijd niets verraadt.
    const ok = await verifyPassword(data.password, user?.password_hash ?? (await getDummyHash()));
    if (!user || !ok) {
      for (const k of keys) recordFailure(k);
      throw new UserError("E-mailadres of wachtwoord klopt niet.");
    }
    clearFailures(keys[0]!);
    await createSession(user.id);
    return { ok: true as const };
  });

export const logoutFn = createServerFn({ method: "POST" }).handler(async () => {
  await destroySession();
  return { ok: true as const };
});

// ---- 2FA ----

/** Start (of herstart) het instellen van 2FA voor een account dat nog geen bevestigde code heeft. */
export const startTotpSetupFn = createServerFn({ method: "POST" }).handler(async () => {
  const s = await requireSession();
  if (s.user.totpConfirmed) throw new UserError("2FA is al ingesteld.");
  const sql = await db();
  const secret = newTotpSecret();
  await sql`update users set totp_secret_enc = ${encryptText(secret.toString("base64"))} where id = ${s.user.id}`;
  const uri = otpauthUri(s.user.email, secret);
  return {
    qr: await QRCode.toDataURL(uri, { margin: 1, width: 240 }),
    secret: base32Encode(secret),
  };
});

export const verifyTotpFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ code: z.string().regex(/^\d{6}$/) }))
  .handler(async ({ data }) => {
    const s = await requireSession();
    const key = `totp:${s.user.id}`;
    assertNotLimited(key);
    const sql = await db();
    const [row] = await sql<{ totp_secret_enc: string | null; last_totp_step: string | null }[]>`
      select totp_secret_enc, last_totp_step from users where id = ${s.user.id}
    `;
    if (!row?.totp_secret_enc) throw new UserError("2FA is nog niet gestart.");
    const secret = Buffer.from(decryptText(row.totp_secret_enc), "base64");
    const last = row.last_totp_step === null ? null : Number(row.last_totp_step);
    const step = verifyTotp(secret, data.code, last);
    if (step === null) {
      recordFailure(key);
      throw new UserError("Code onjuist of al gebruikt. Wacht op een nieuwe code en probeer opnieuw.");
    }
    // Atomair: dezelfde stap kan nooit twee keer slagen.
    const updated = await sql`
      update users set last_totp_step = ${step}, totp_confirmed = true
      where id = ${s.user.id} and (last_totp_step is null or last_totp_step < ${step})
      returning id
    `;
    if (updated.length === 0) throw new UserError("Code al gebruikt. Wacht op een nieuwe code.");
    clearFailures(key);
    await markAal2(s.sessionId);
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
    return {
      displayName: u.display_name,
      email: u.email,
      dailyMinutes: Number(u.daily_minutes),
      leaveDays: Number(u.leave_days),
      recupDays: Number(u.recup_days),
      carryOverMinutes: Number(u.carry_over_minutes),
      bikeKmOneWay: Number(u.bike_km_one_way),
      bikeRate: Number(u.bike_rate),
    };
  },
);

export const updateProfileFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      displayName: z.string().trim().min(1).max(100),
      weekHours: z.union([z.literal(38), z.literal(40)]),
      leaveDays: z.number().min(0).max(100),
      carryOverMinutes: z.number().int().min(-100_000).max(100_000),
      bikeKmOneWay: z.number().min(0).max(500),
      bikeRate: z.number().min(0).max(5),
    }),
  )
  .handler(async ({ data }) => {
    const s = await requireAal2();
    const sql = await db();
    // 40-urenweek: 8u per dag en 12 recupdagen. 38-urenweek: 7u36 per dag en geen recup.
    const daily = data.weekHours === 40 ? 480 : 456;
    const recup = data.weekHours === 40 ? 12 : 0;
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

/**
 * Wachtwoord van een collega opnieuw instellen (er is geen e-mail voor "vergeten").
 * De 2FA van die gebruiker blijft ongemoeid: wie het nieuwe wachtwoord kent, heeft dus nog steeds
 * de authenticator-code van de gebruiker nodig en kan zijn gegevens niet inkijken.
 */
export const adminResetPasswordFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.string().uuid(), password }))
  .handler(async ({ data }) => {
    const s = await requireAdmin();
    if (data.id === s.user.id) throw new UserError("Wijzig je eigen wachtwoord via Instellingen.");
    const sql = await db();
    const updated = await sql`
      update users set password_hash = ${await hashPassword(data.password)} where id = ${data.id} returning id
    `;
    if (updated.length === 0) throw new UserError("Account niet gevonden.");
    await sql`delete from sessions where user_id = ${data.id}`;
    return { ok: true as const };
  });
