#!/usr/bin/env bash
# Local development only: drops and recreates the public schema, then applies all migrations.
# Requires the OWNER role (DIRECT_DATABASE_URL) and the non-owner app role to exist.
set -euo pipefail
DB_NAME="${1:-ayorshiftz_dev}"
OWNER="${OWNER_USER:-$(whoami)}"
APP_ROLE="ayorshiftz_app"
psql -d "$DB_NAME" -v ON_ERROR_STOP=1 -q -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public; GRANT USAGE, CREATE ON SCHEMA public TO $APP_ROLE;"
DIRECT_DATABASE_URL="postgresql://$OWNER@localhost:5432/$DB_NAME?schema=public" \
DATABASE_URL="postgresql://$OWNER@localhost:5432/$DB_NAME?schema=public" \
  npx prisma migrate deploy
