/** Databaseschema. Voeg nieuwe wijzigingen toe als extra item met een hoger id; pas oude nooit aan. */
export const MIGRATIONS: { id: number; sql: string }[] = [
  {
    id: 1,
    sql: `
      create table users (
        id uuid primary key default gen_random_uuid(),
        email text not null unique,
        password_hash text not null,
        display_name text not null default '',
        role text not null default 'user' check (role in ('admin', 'user')),
        totp_secret_enc text,
        totp_confirmed boolean not null default false,
        last_totp_step bigint,
        must_change_password boolean not null default false,
        daily_minutes int not null default 480,
        leave_days numeric not null default 44,
        recup_days numeric not null default 12,
        carry_over_minutes int not null default 0,
        bike_km_one_way numeric not null default 0,
        bike_rate numeric not null default 0.37,
        created_at timestamptz not null default now()
      );

      create table sessions (
        id text primary key,
        user_id uuid not null references users (id) on delete cascade,
        aal2 boolean not null default false,
        created_at timestamptz not null default now(),
        expires_at timestamptz not null
      );
      create index sessions_user_idx on sessions (user_id);

      create table entries (
        id uuid primary key default gen_random_uuid(),
        user_id uuid not null references users (id) on delete cascade,
        date date not null,
        time_in time,
        time_out time,
        type text not null default '',
        comment text not null default '',
        bike boolean not null default false,
        created_at timestamptz not null default now(),
        unique (user_id, date)
      );
    `,
  },
  {
    id: 2,
    sql: `
      create table password_resets (
        token_hash text primary key,
        user_id uuid not null references users (id) on delete cascade,
        expires_at timestamptz not null,
        created_at timestamptz not null default now()
      );
      create index password_resets_user_idx on password_resets (user_id);
    `,
  },
  {
    id: 3,
    sql: `
      create table schedule_rules (
        id uuid primary key default gen_random_uuid(),
        user_id uuid not null references users (id) on delete cascade,
        kind text not null check (kind in ('deeltijdse prestaties', 'deeltijdswerken')),
        part text not null check (part in ('dag', 'voormiddag', 'namiddag')),
        weekdays smallint[] not null
          check (cardinality(weekdays) between 1 and 5 and weekdays <@ array[1, 2, 3, 4, 5]::smallint[]),
        date_from date not null,
        date_to date,
        created_at timestamptz not null default now(),
        check (date_to is null or date_to >= date_from)
      );
      create index schedule_rules_user_idx on schedule_rules (user_id);
    `,
  },
  {
    id: 4,
    sql: `
      create table invites (
        token_hash text primary key,
        expires_at timestamptz not null,
        created_at timestamptz not null default now()
      );
    `,
  },
];
