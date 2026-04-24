#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'EOF'
Usage:
  scripts/legacy/start-export-emulator.sh [native|datastore] [port] [overall_export_metadata]

Defaults:
  mode: native
  port: 8802
  overall_export_metadata:
    /Users/uenoyama/Downloads/2026-03-12T08:26:40_91196/2026-03-12T08:26:40_91196.overall_export_metadata

Examples:
  scripts/legacy/start-export-emulator.sh
  scripts/legacy/start-export-emulator.sh datastore 8801
  scripts/legacy/start-export-emulator.sh native 8802 /path/to/export.overall_export_metadata
EOF
}

MODE="${1:-native}"
PORT="${2:-8802}"
EXPORT_METADATA="${3:-/Users/uenoyama/Downloads/2026-03-12T08:26:40_91196/2026-03-12T08:26:40_91196.overall_export_metadata}"

case "$MODE" in
  native)
    DATABASE_MODE="firestore-native"
    ;;
  datastore)
    DATABASE_MODE="datastore-mode"
    ;;
  -h|--help|help)
    usage
    exit 0
    ;;
  *)
    echo "Unknown mode: $MODE" >&2
    usage >&2
    exit 1
    ;;
esac

if [[ ! -f "$EXPORT_METADATA" ]]; then
  echo "overall_export_metadata not found: $EXPORT_METADATA" >&2
  exit 1
fi

if ! command -v gcloud >/dev/null 2>&1; then
  echo "gcloud is required" >&2
  exit 1
fi

if [[ -z "${JAVA_HOME:-}" ]] && [[ -d /opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home ]]; then
  export JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home
fi

if [[ -n "${JAVA_HOME:-}" ]]; then
  export PATH="$JAVA_HOME/bin:$PATH"
fi

if ! command -v java >/dev/null 2>&1; then
  cat >&2 <<'EOF'
Java runtime not found.

If Homebrew OpenJDK 21 is installed, run:
  export JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home
  export PATH="$JAVA_HOME/bin:$PATH"
EOF
  exit 1
fi

exec gcloud beta emulators firestore start \
  --database-mode="$DATABASE_MODE" \
  --host-port="127.0.0.1:${PORT}" \
  --import-data="$EXPORT_METADATA"
