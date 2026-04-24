#!/bin/zsh

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
source "${SCRIPT_DIR}/load_local_env.sh"
load_acp_local_env

usage() {
  printf '%s\n' \
    'usage: scripts/acp/acpctl webhook-notify <message> [path] [status]' \
    '' \
    'Send a plain Discord webhook notification using ACP_DISCORD_WEBHOOK_URL or' \
    'DISCORD_ACP_WEBHOOK_URL.' \
    '' \
    'examples:' \
    '  scripts/acp/acpctl webhook-notify "Plan saved" "docs/plans/2026-03-22_task44-1.md"' \
    '  scripts/acp/acpctl webhook-notify "Implementation done" "docs/plans/2026-03-22_task44-1.md" done'
}

if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
  usage
  exit 0
fi

WEBHOOK_URL="${ACP_DISCORD_WEBHOOK_URL:-${DISCORD_ACP_WEBHOOK_URL:-}}"

if [[ -z "$WEBHOOK_URL" ]]; then
  echo "ACP_DISCORD_WEBHOOK_URL or DISCORD_ACP_WEBHOOK_URL is required" >&2
  exit 2
fi

if [[ $# -lt 1 ]]; then
  usage >&2
  exit 2
fi

message="$1"
path="${2:-}"
notify_status="${3:-}"

content="$message"
if [[ -n "$path" ]]; then
  content="$content $path"
fi
if [[ -n "$notify_status" ]]; then
  content="[$notify_status] $content"
fi

payload="$(python3 - "$content" <<'PY'
import json
import sys

print(json.dumps({"content": sys.argv[1]}, ensure_ascii=False))
PY
)"

curl -sS -X POST "$WEBHOOK_URL" \
  -H 'Content-Type: application/json' \
  -d "$payload" \
  >/dev/null
