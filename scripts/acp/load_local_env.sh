#!/bin/zsh

setopt local_options no_unset

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

load_acp_local_env() {
  local resolved_exports
  resolved_exports="$(
    python3 - "${SCRIPT_DIR}" <<'PY'
import os
import shlex
import sys

sys.path.insert(0, sys.argv[1])

from env_loader import resolve_acp_env

for key, info in resolve_acp_env().items():
    if os.environ.get(key):
        continue
    print(f"export {key}={shlex.quote(info['value'])}")
PY
  )"

  if [[ -n "${resolved_exports}" ]]; then
    eval "${resolved_exports}"
  fi
}
