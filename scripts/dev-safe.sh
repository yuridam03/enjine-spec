#!/bin/zsh

set -euo pipefail

script_dir=$(cd -- "$(dirname -- "$0")" && pwd)
project_root=$(cd -- "$script_dir/.." && pwd)
dist_dir="${NEXT_DIST_DIR:-.next}"
dist_root="$project_root/$dist_dir"
clean=1
args=()

for arg in "$@"; do
  case "$arg" in
    --no-clean)
      clean=0
      ;;
    *)
      args+=("$arg")
      ;;
  esac
done

if [[ "$clean" -eq 1 ]]; then
  rm -rf "$dist_root/dev" "$dist_root/cache"
fi

cd "$project_root"
exec "$project_root/node_modules/.bin/next" dev "${args[@]}"
