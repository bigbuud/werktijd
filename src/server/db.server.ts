import postgres from "postgres";

import { MIGRATIONS } from "./migrations.server";

export type Sql = ReturnType<typeof postgres>;

let client: Sql | undefined;
let ready: Promise<Sql> | undefined;

function connect(): Sql {
  const url = process.env["DATABASE_URL"];
  if (!url) throw new Error("DATABASE_URL ontbreekt.");
  return postgres(url, { max: 10, onnotice: () => {} });
}

async function migrate(sql: Sql): Promise<void> {
  await sql.begin(async (tx) => {
    // Eén instantie tegelijk migreren, ook als er meerdere containers starten.
    await tx`select pg_advisory_xact_lock(727301)`;
    await tx`create table if not exists schema_migrations (id int primary key, applied_at timestamptz not null default now())`;
    const done = new Set((await tx<{ id: number }[]>`select id from schema_migrations`).map((r) => r.id));
    for (const m of MIGRATIONS) {
      if (done.has(m.id)) continue;
      await tx.unsafe(m.sql);
      await tx`insert into schema_migrations (id) values (${m.id})`;
    }
  });
}

/** Geeft de databaseverbinding terug nadat het schema up-to-date is. */
export function db(): Promise<Sql> {
  if (!ready) {
    client ??= connect();
    const sql = client;
    ready = migrate(sql)
      .then(() => sql)
      .catch((err) => {
        ready = undefined;
        throw err;
      });
  }
  return ready;
}
