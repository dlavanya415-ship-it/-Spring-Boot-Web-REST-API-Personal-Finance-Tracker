#!/usr/bin/env bash
set -euo pipefail

# One-command test and run helper for the Personal Finance Tracker Spring Boot API.
# Usage:
#   ./run.sh          # run tests, then start API on port 8080 (or $PORT)
#   ./run.sh test     # run Maven tests only
#   ./run.sh run      # start API directly with external ./config/application.properties

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

MODE="${1:-all}"

require_tool() {
  local name="$1"
  if ! command -v "$name" >/dev/null 2>&1; then
    echo "Error: '$name' is required but was not found on PATH." >&2
    exit 1
  fi
}

require_tool java
require_tool mvn

JAVA_MAJOR="$(java -version 2>&1 | awk -F'[\".]' '/version/ {v = ($2 == 1 ? $3 : $2); gsub(/[^0-9]/, "", v); print v; exit}')"
if [[ -z "${JAVA_MAJOR}" || "${JAVA_MAJOR}" -lt 21 ]]; then
  echo "Error: Java 21 or newer is required (detected: ${JAVA_MAJOR:-unknown})." >&2
  exit 1
fi

run_tests() {
  echo "==> Running unit, MockMvc, and timing-budget tests..."
  mvn -B --no-transfer-progress test
}

start_server() {
  echo "==> Starting Personal Finance Tracker API (config: ./config/application.properties)..."
  exec mvn -B --no-transfer-progress spring-boot:run \
    -Dspring-boot.run.arguments="--spring.config.additional-location=optional:file:./config/"
}

case "$MODE" in
  test)
    run_tests
    ;;
  run)
    start_server
    ;;
  all)
    run_tests
    start_server
    ;;
  *)
    echo "Usage: ./run.sh [all|test|run]" >&2
    exit 1
    ;;
esac
