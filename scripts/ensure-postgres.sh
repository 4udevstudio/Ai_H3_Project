#!/usr/bin/env bash
# Start the bundled Postgres when DATABASE_URL is unset or its host is
# 127.0.0.1 / localhost. Any other postgres URL is a user-supplied database:
# skip Docker, including when Docker is not installed.
# Sourced by install.sh, start.sh, start-fast.sh, and update.sh.

database_host() {
  local rest="${1#*://}"
  rest="${rest#*@}"
  rest="${rest%%/*}"
  rest="${rest%%:*}"
  printf '%s\n' "$rest"
}

is_bundled_database_url() {
  local url="$1"
  local host
  [[ -z "$url" ]] && return 0
  host="$(database_host "$url")"
  host="$(printf '%s' "$host" | tr '[:upper:]' '[:lower:]')"
  [[ "$host" == "127.0.0.1" || "$host" == "localhost" ]]
}

is_stock_placeholder() {
  local url="$1"
  [[ -z "$url" ]] && return 0
  [[ "$url" == "postgresql://reelfire:reelfirepassword@127.0.0.1:5432/reelfire?schema=public" ]] && return 0
  [[ "$url" == "postgres://reelfire:reelfirepassword@127.0.0.1:5432/reelfire?schema=public" ]] && return 0
  [[ "$url" == "postgresql://reelfire:reelfirepassword@localhost:5432/reelfire?schema=public" ]] && return 0
  [[ "$url" == "postgres://reelfire:reelfirepassword@localhost:5432/reelfire?schema=public" ]] && return 0
  return 1
}

ensure_postgres() {
  if [[ -f .env ]]; then
    node "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/ensure-postgres-password.mjs"
  fi

  local url="${DATABASE_URL:-}"

  if [[ -z "$url" && -f .env ]]; then
    url="$(grep -E '^DATABASE_URL=' .env | tail -n 1 | cut -d= -f2- | tr -d '"' | tr -d "'" | tr -d '\r')"
  fi

  if [[ -n "$url" && "$url" == postgres* ]] && ! is_bundled_database_url "$url"; then
    echo "[INFO] DATABASE_URL points at an existing Postgres. Skipping Docker."
    return 0
  fi

  if ! command -v docker >/dev/null 2>&1 || ! docker compose version >/dev/null 2>&1; then
    if [[ -n "$url" && "$url" == postgres* ]] && ! is_stock_placeholder "$url"; then
      echo "[INFO] Docker was not found. Using the DATABASE_URL already set."
      return 0
    fi
    echo "[ERROR] Docker is required to start reelfire-postgres."
    echo "        Install Docker, or set DATABASE_URL to an existing Postgres."
    exit 1
  fi

  echo "[INFO] Starting reelfire-postgres (docker compose up -d postgres)"
  docker compose up -d postgres

  local _
  for _ in $(seq 1 60); do
    if docker compose exec -T postgres pg_isready -U reelfire -d reelfire >/dev/null 2>&1; then
      echo "[INFO] Postgres is healthy"
      return 0
    fi
    sleep 1
  done

  echo "[ERROR] reelfire-postgres did not become healthy in time."
  exit 1
}
