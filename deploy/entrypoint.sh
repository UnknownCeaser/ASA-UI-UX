#!/bin/bash
# ASA container entrypoint.
#
# Order of operations (idempotent on warm restart since /var/lib/postgresql/data
# survives within the running container):
#   1. initdb if PGDATA looks empty
#   2. start postgres in the background
#   3. wait until it accepts connections
#   4. create role + db on first boot, apply schema
#   5. exec the Node server in the foreground (so tini reaps it)

set -euo pipefail

PG_BIN="/usr/libexec/postgresql16"
[ -x "${PG_BIN}/postgres" ] || PG_BIN="/usr/bin"

if [ ! -s "${PGDATA}/PG_VERSION" ]; then
  echo "[asa] initdb ${PGDATA}"
  su-exec postgres "${PG_BIN}/initdb" -D "${PGDATA}" -E UTF8 --locale=C >/dev/null
  # Loopback-only, trust auth for the local app — there is no other tenant
  # on this container.
  echo "host all all 127.0.0.1/32 trust" >> "${PGDATA}/pg_hba.conf"
  echo "listen_addresses = '127.0.0.1'" >> "${PGDATA}/postgresql.conf"
fi

echo "[asa] starting postgres"
su-exec postgres "${PG_BIN}/postgres" -D "${PGDATA}" &
PG_PID=$!

# Wait for postgres to come up.
for i in $(seq 1 30); do
  if su-exec postgres "${PG_BIN}/pg_isready" -h 127.0.0.1 -p 5432 >/dev/null 2>&1; then
    break
  fi
  sleep 0.5
done

# Bootstrap on first boot — role + db; ignore "already exists".
su-exec postgres "${PG_BIN}/psql" -h 127.0.0.1 -d postgres <<'SQL' || true
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'asa') THEN
    CREATE ROLE asa LOGIN PASSWORD 'asa';
  END IF;
END $$;
SQL
su-exec postgres "${PG_BIN}/createdb" -h 127.0.0.1 -O asa asa_prod 2>/dev/null || true

# Apply schema (CREATE TABLE IF NOT EXISTS — safe to re-run).
PGPASSWORD=asa "${PG_BIN}/psql" -h 127.0.0.1 -U asa -d asa_prod \
  -f /app/scripts/../src/db/schema.sql 2>/dev/null || \
PGPASSWORD=asa "${PG_BIN}/psql" -h 127.0.0.1 -U asa -d asa_prod \
  -c "$(cat <<'SQL'
CREATE TABLE IF NOT EXISTS boards (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE IF NOT EXISTS designs (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prompt       TEXT NOT NULL,
  filepath     TEXT NOT NULL,
  variation    JSONB,
  style_preset JSONB,
  board_id     UUID REFERENCES boards(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE IF NOT EXISTS style_presets (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       TEXT NOT NULL UNIQUE,
  preset     JSONB NOT NULL,
  source_id  UUID REFERENCES designs(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS designs_board_id_idx ON designs (board_id);
CREATE INDEX IF NOT EXISTS designs_created_at_idx ON designs (created_at DESC);
CREATE INDEX IF NOT EXISTS style_presets_name_idx ON style_presets (name);
SQL
)"

echo "[asa] starting node server on :${PORT}"
exec node --experimental-strip-types ./dist/server/index.js
