#!/bin/zsh

set -euo pipefail

usage() {
  printf '%s\n' \
    'usage: scripts/acp/acpctl review <plan-reviewer|code-reviewer|security> [advisory|implementation] [options] [-- <file>...]' \
    '' \
    'options:' \
    '  --check <command>   Limit verification to an explicit command. May be repeated.' \
    '  --context <text>    Add one short context sentence to the delegate prompt.' \
    '  --dry-run           Print the computed prompt and exit.' \
    '' \
    'examples:' \
    '  scripts/acp/acpctl review code-reviewer advisory -- src/app/foo.ts src/lib/bar.ts' \
    '  scripts/acp/acpctl review plan-reviewer advisory -- docs/plans/2026-03-22_task44-1.md' \
    '  scripts/acp/acpctl review code-reviewer implementation --check "npm run test -- src/foo.test.ts" -- src/foo.ts src/foo.test.ts'
}

if [[ $# -lt 1 || "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
  usage
  exit 0
fi

role="$1"
shift

case "$role" in
  plan-reviewer|code-reviewer|security)
    ;;
  *)
    echo "unsupported role: $role" >&2
    usage >&2
    exit 2
    ;;
esac

mode="advisory"
if [[ $# -gt 0 && ( "$1" == "advisory" || "$1" == "implementation" ) ]]; then
  mode="$1"
  shift
fi

typeset -a checks target_files
context_note="${CODEX_REVIEW_CONTEXT:-}"
dry_run=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --check)
      if [[ $# -lt 2 ]]; then
        echo "--check requires a command" >&2
        exit 2
      fi
      checks+=("$2")
      shift 2
      ;;
    --context)
      if [[ $# -lt 2 ]]; then
        echo "--context requires text" >&2
        exit 2
      fi
      context_note="$2"
      shift 2
      ;;
    --dry-run)
      dry_run=1
      shift
      ;;
    --)
      shift
      target_files+=("$@")
      break
      ;;
    *)
      echo "unknown argument: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

typeset -U fallback_targets
if [[ ${#target_files[@]} -eq 0 ]]; then
  while IFS= read -r file; do
    [[ -n "$file" ]] || continue
    case "$file" in
      .next*|.tmp*|node_modules/*|docs/screenshots/*)
        continue
        ;;
    esac
    fallback_targets+=("$file")
  done < <(
    {
      git diff --name-only --relative -- . || true
      git diff --cached --name-only --relative -- . || true
      git ls-files --others --exclude-standard
    } | awk 'NF'
  )
  target_files=("${fallback_targets[@]}")
fi

if [[ ${#target_files[@]} -eq 0 ]]; then
  echo "no review targets found; pass files after -- or create a diff first" >&2
  exit 2
fi

typeset -U target_files checks

target_block=""
for file in "${target_files[@]}"; do
  target_block+="- ${file}"$'\n'
done

check_block=""
if [[ ${#checks[@]} -gt 0 ]]; then
  for check in "${checks[@]}"; do
    check_block+="- ${check}"$'\n'
  done
else
  check_block+="- No repo-wide verification command was pre-approved."$'\n'
  check_block+="- Run only lightweight checks directly tied to the listed files."$'\n'
fi

project_name="${CODEX_REVIEW_PROJECT:-${PWD:t}}"

if [[ -n "${CODEX_REVIEW_PROMPT:-}" ]]; then
  prompt="$CODEX_REVIEW_PROMPT"
else
  prompt=$(printf '%s\n' \
    "Review only the scoped changes below as the ${role} in ${mode} mode." \
    '' \
    'Target files:' \
    "${target_block}Rules:" \
    '- Treat the listed files as the primary review scope. Open only the minimum directly-related imports, callers, tests, or config needed to validate them.' \
    '- Do not do a repo-wide scan.' \
    '- Do not read workspace meta docs such as SOUL.md, USER.md, MEMORY.md, or unrelated plan files unless the target files explicitly depend on them.' \
    '- Prefer actionable findings over exhaustive exploration.' \
    '- In implementation mode, keep edits bounded to the target files and directly-related tests/config. Do not expand the scope casually.' \
    '' \
    'Verification commands:' \
    "${check_block}Additional context:" \
    "${context_note:-- none}")
fi

if command -v timeout >/dev/null 2>&1; then
  runner=(timeout 360s)
elif command -v gtimeout >/dev/null 2>&1; then
  runner=(gtimeout 360s)
else
  runner=()
fi

if [[ $dry_run -eq 1 ]]; then
  printf '%s\n' \
    "role: ${role}" \
    "mode: ${mode}" \
    "project: ${project_name}" \
    'targets:' \
    "${target_block}checks:" \
    "${check_block}prompt:" \
    "${prompt}"
  exit 0
fi

typeset -a delegate_args
delegate_args=(
  --role "$role"
  --project "$project_name"
  --mode "$mode"
  --full-auto
)

for file in "${target_files[@]}"; do
  delegate_args+=(--file "$file")
done

"${runner[@]}" codex-delegate "${delegate_args[@]}" "$prompt" </dev/null
