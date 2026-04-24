#!/bin/zsh

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
OUTPUT_ROOT="${PROJECT_ROOT}/docs/reference-site/raw"
BASE_URL="https://kensetsu-engine.jp"
CDN_HOST="cdn.cuezilla-cms.com"
USER_AGENT="Mozilla/5.0"

typeset -A PAGE_PATHS
PAGE_PATHS=(
  top /
  about /about
  faq /faq
  terms /terms
  trade-law /trade-law
  privacypolicy /privacypolicy
  inquiry /form/inquiry
)

usage() {
  printf '%s\n' \
    'usage: scripts/save-reference-site.sh <command> [args...]' \
    '' \
    'Download kensetsu-engine.jp HTML plus linked assets, similar to Chrome "Webpage, Complete".' \
    '' \
    'commands:' \
    '  list                 Show built-in page slugs.' \
    '  fetch <slug>         Download one built-in page into docs/reference-site/raw/<slug>/' \
    '  fetch-url <url> <slug>' \
    '                       Download an arbitrary URL into docs/reference-site/raw/<slug>/' \
    '  fetch-all            Download all built-in pages.' \
    '' \
    'examples:' \
    '  scripts/save-reference-site.sh list' \
    '  scripts/save-reference-site.sh fetch top' \
    '  scripts/save-reference-site.sh fetch-url https://kensetsu-engine.jp/about about' \
    '  scripts/save-reference-site.sh fetch-all'
}

ensure_tools() {
  command -v wget >/dev/null 2>&1 || {
    echo 'wget is required' >&2
    exit 2
  }
}

fetch_page() {
  local url="$1"
  local slug="$2"
  local destination="${OUTPUT_ROOT}/${slug}"

  rm -rf "${destination}"
  mkdir -p "${destination}"

  wget \
    --page-requisites \
    --convert-links \
    --adjust-extension \
    --span-hosts \
    --domains "kensetsu-engine.jp,${CDN_HOST}" \
    --no-host-directories \
    --directory-prefix "${destination}" \
    --user-agent "${USER_AGENT}" \
    "${url}"

  printf 'saved: %s\n' "${destination}"
}

list_pages() {
  local slug
  for slug in ${(ok)PAGE_PATHS}; do
    printf '%s\t%s%s\n' "${slug}" "${BASE_URL}" "${PAGE_PATHS[$slug]}"
  done
}

main() {
  ensure_tools

  local command="${1:-}"
  case "${command}" in
    help|-h|--help|'')
      usage
      ;;
    list)
      list_pages
      ;;
    fetch)
      local slug="${2:-}"
      if [[ -z "${slug}" ]]; then
        echo 'fetch requires <slug>' >&2
        exit 2
      fi
      if [[ -z "${PAGE_PATHS[$slug]:-}" ]]; then
        echo "unknown slug: ${slug}" >&2
        exit 2
      fi
      fetch_page "${BASE_URL}${PAGE_PATHS[$slug]}" "${slug}"
      ;;
    fetch-url)
      local url="${2:-}"
      local slug="${3:-}"
      if [[ -z "${url}" || -z "${slug}" ]]; then
        echo 'fetch-url requires <url> <slug>' >&2
        exit 2
      fi
      fetch_page "${url}" "${slug}"
      ;;
    fetch-all)
      local slug
      for slug in ${(ok)PAGE_PATHS}; do
        fetch_page "${BASE_URL}${PAGE_PATHS[$slug]}" "${slug}"
      done
      ;;
    *)
      echo "unknown command: ${command}" >&2
      usage >&2
      exit 2
      ;;
  esac
}

main "$@"
