#!/usr/bin/env python3

from __future__ import annotations

import argparse
from datetime import datetime
import json
import shlex
import subprocess
from pathlib import Path
from pathlib import PurePosixPath
import time


DEFAULT_HOST = "162.43.33.165"
DEFAULT_USER = "enjine_deployer"
DEFAULT_PORT = 3037
DEFAULT_APP_DIR = "/var/www/enjine-test"
DEFAULT_BASE_URL = "http://127.0.0.1:3037"


def run_command(command: list[str]) -> tuple[int, str, str]:
    completed = subprocess.run(command, capture_output=True, text=True)
    return completed.returncode, completed.stdout.strip(), completed.stderr.strip()


def ssh_command(user: str, host: str, remote_command: str) -> list[str]:
    return [
        "ssh",
        "-o",
        "BatchMode=yes",
        "-o",
        "ConnectTimeout=10",
        f"{user}@{host}",
        remote_command,
    ]


def remote_cd_command(app_dir: str, command: str) -> str:
    return f"cd {shlex.quote(app_dir)} && {command}"


def parse_remote_int(stdout: str, field_name: str) -> int:
    try:
        return int(stdout.strip() or "0")
    except ValueError as exc:
        raise SystemExit(f"failed to parse {field_name}: {stdout!r}") from exc


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="scripts/acp/acpctl test-env-runtime",
        description="Show operational help, verification commands, and handoff text for enjine-test runtime ownership.",
    )
    subparsers = parser.add_subparsers(dest="command", required=True)

    subparsers.add_parser("help", help="Show the canonical runtime/runbook summary.")

    verify = subparsers.add_parser("verify", help="Run local or remote verification checks.")
    verify.add_argument("--remote", action="store_true", help="Run checks against the remote test VPS over SSH.")
    verify.add_argument("--host", default=DEFAULT_HOST, help="Remote VPS host. Default: %(default)s")
    verify.add_argument("--user", default=DEFAULT_USER, help="Remote SSH user. Default: %(default)s")
    verify.add_argument("--port", type=int, default=DEFAULT_PORT, help="Expected application port. Default: %(default)s")
    verify.add_argument(
        "--base-url",
        default=DEFAULT_BASE_URL,
        help="Base URL for local HTTP verification. Default: %(default)s",
    )
    verify.add_argument("--json", action="store_true", help="Emit machine-readable JSON.")

    handoff = subparsers.add_parser("handoff", help="Generate a handoff message for root-side cutover work.")
    handoff.add_argument("--for-armando", action="store_true", help="Emit Discord-ready text for Armando.")
    handoff.add_argument("--host", default=DEFAULT_HOST, help="Remote VPS host. Default: %(default)s")
    handoff.add_argument("--user", default=DEFAULT_USER, help="Remote SSH user. Default: %(default)s")
    handoff.add_argument("--port", type=int, default=DEFAULT_PORT, help="Expected application port. Default: %(default)s")
    handoff.add_argument("--json", action="store_true", help="Emit machine-readable JSON.")

    deploy = subparsers.add_parser(
        "deploy",
        help="Sync explicit files to the test VPS, build remotely, and cut over by killing the current MainPID.",
    )
    deploy.add_argument("paths", nargs="+", help="Repo-relative file paths to sync to the remote app dir.")
    deploy.add_argument("--host", default=DEFAULT_HOST, help="Remote VPS host. Default: %(default)s")
    deploy.add_argument("--user", default=DEFAULT_USER, help="Remote SSH user. Default: %(default)s")
    deploy.add_argument("--port", type=int, default=DEFAULT_PORT, help="Expected application port. Default: %(default)s")
    deploy.add_argument("--app-dir", default=DEFAULT_APP_DIR, help="Remote app directory. Default: %(default)s")
    deploy.add_argument(
        "--base-url",
        default=DEFAULT_BASE_URL,
        help="Base URL for post-cutover HTTP verification. Default: %(default)s",
    )
    deploy.add_argument(
        "--npm-install",
        action="store_true",
        help="Run npm install before build. Use when package manifests or dependencies changed.",
    )
    deploy.add_argument(
        "--timeout-seconds",
        type=int,
        default=30,
        help="Wait time for systemd auto-restart after killing MainPID. Default: %(default)s",
    )
    deploy.add_argument("--skip-verify", action="store_true", help="Skip post-cutover verify checks.")
    deploy.add_argument("--dry-run", action="store_true", help="Print the planned commands without executing them.")
    deploy.add_argument(
        "--allow-dirty",
        action="store_true",
        help="Allow deploy from a dirty worktree. Use only for emergencies; a manifest will still be recorded.",
    )
    deploy.add_argument(
        "--manifest-out",
        help="Optional path for the deploy manifest JSON. Default: tmp/test-env-deploy-manifests/<timestamp>.json",
    )
    deploy.add_argument("--json", action="store_true", help="Emit machine-readable JSON.")

    return parser


def repo_root() -> Path:
    return Path(__file__).resolve().parents[2]


def current_commit() -> str:
    code, stdout, _stderr = run_command(["git", "-C", str(repo_root()), "rev-parse", "--short", "HEAD"])
    return stdout if code == 0 and stdout else "HEAD"


def current_branch() -> str:
    code, stdout, _stderr = run_command(
        ["git", "-C", str(repo_root()), "rev-parse", "--abbrev-ref", "HEAD"]
    )
    return stdout if code == 0 and stdout else "HEAD"


def git_status_porcelain() -> list[str]:
    code, stdout, stderr = run_command(["git", "-C", str(repo_root()), "status", "--short"])
    if code != 0:
        raise SystemExit(stderr or "failed to read git status")
    return [line for line in stdout.splitlines() if line.strip()]


def default_manifest_path() -> Path:
    timestamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    return repo_root() / "tmp" / "test-env-deploy-manifests" / f"{timestamp}.json"


def resolve_manifest_path(raw_path: str | None) -> Path:
    if not raw_path:
        return default_manifest_path()

    candidate = Path(raw_path)
    return candidate if candidate.is_absolute() else repo_root() / candidate


def write_manifest(path: Path, payload: dict[str, object]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def resolve_sync_targets(paths: list[str], app_dir: str) -> list[tuple[Path, PurePosixPath]]:
    root = repo_root().resolve()
    targets: list[tuple[Path, PurePosixPath]] = []

    for raw_path in paths:
        candidate = Path(raw_path)
        local_path = (root / candidate).resolve() if not candidate.is_absolute() else candidate.resolve()
        try:
            relative_path = local_path.relative_to(root)
        except ValueError as exc:
            raise SystemExit(f"path must stay inside repo root: {raw_path}") from exc
        if not local_path.exists():
            raise SystemExit(f"path does not exist: {raw_path}")
        if not local_path.is_file():
            raise SystemExit(f"path must be a file: {raw_path}")
        targets.append((local_path, PurePosixPath(app_dir) / relative_path.as_posix()))

    return targets


def read_remote_service_state(user: str, host: str) -> tuple[int, str]:
    code, stdout, stderr = run_command(
        ssh_command(
            user,
            host,
            "systemctl show enjine-test --property=MainPID --value && "
            "systemctl show enjine-test --property=SubState --value",
        )
    )
    if code != 0:
        raise SystemExit(stderr or "failed to read remote systemd state")

    lines = stdout.splitlines()
    if len(lines) < 2:
        raise SystemExit(f"unexpected systemd state output: {stdout!r}")

    return parse_remote_int(lines[0], "MainPID"), lines[1].strip()


def wait_for_restarted_service(user: str, host: str, previous_pid: int, timeout_seconds: int) -> tuple[int, str]:
    deadline = time.monotonic() + timeout_seconds
    latest_pid = previous_pid
    latest_state = "unknown"

    while time.monotonic() < deadline:
        latest_pid, latest_state = read_remote_service_state(user, host)
        if latest_pid > 0 and latest_pid != previous_pid and latest_state == "running":
            return latest_pid, latest_state
        time.sleep(1)

    raise SystemExit(
        f"timed out waiting for enjine-test to restart; latest pid={latest_pid}, state={latest_state}"
    )


def cmd_help() -> int:
    lines = [
        "enjine-test runtime runbook",
        "",
        "authoritative runtime:",
        "  - systemd service: enjine-test",
        "  - process owner: enjine_deployer",
        f"  - listen port: {DEFAULT_PORT}",
        "  - PM2: rollback-only, not the source of truth",
        "",
        "repo artifacts:",
        f"  - launcher: {repo_root() / 'scripts/deploy/start-test-env.sh'}",
        f"  - unit template: {repo_root() / 'ops/systemd/enjine-test.service'}",
        f"  - plan: {repo_root() / 'docs/plans/2026-03-30_task43-10_test-env-process-ownership-unification.md'}",
        "",
        "canonical deploy flow:",
        f"  1. ssh {DEFAULT_USER}@{DEFAULT_HOST}",
        f"  2. cd {DEFAULT_APP_DIR}",
        "  3. git pull origin master  # if git-managed, otherwise rsync/scp the changed files",
        "  4. npm install            # package.json changed only",
        "  5. npm run build",
        "  6. sudo systemctl restart enjine-test",
        "  7. sudo systemctl status enjine-test --no-pager",
        "",
        "verification:",
        "  - scripts/acp/acpctl test-env-runtime verify --remote",
        "  - scripts/acp/acpctl test-env-runtime deploy src/app/page.tsx src/components/foo.tsx",
        "  - scripts/acp/acpctl test-env-runtime handoff --for-armando",
        "",
        "known pitfalls:",
        "  - deploy refuses dirty worktrees unless --allow-dirty is explicit",
        "  - every successful deploy writes a manifest under tmp/test-env-deploy-manifests/",
        "  - PATH/NPM_BIN must be explicit in the systemd unit",
        "  - .env.production must not be shell-sourced directly; APPLE_PRIVATE_KEY can break bash parsing",
        "  - when 3037 is already bound, detach the old root PM2 listener before restart",
    ]
    print("\n".join(lines))
    return 0


def verify_checks(remote: bool, user: str, host: str, port: int, base_url: str) -> list[dict[str, object]]:
    if remote:
        commands = [
            ("systemctl_status", ssh_command(user, host, "systemctl status enjine-test --no-pager"), True),
            ("listener", ssh_command(user, host, f"ss -ltnp | grep ':{port} '"), True),
            ("local_http", ssh_command(user, host, f"curl -I -sS {base_url}/admin/login | head -n 1"), True),
        ]
    else:
        commands = [
            ("systemctl_status", ["systemctl", "status", "enjine-test", "--no-pager"], True),
            ("listener", ["zsh", "-lc", f"ss -ltnp | grep ':{port} '"], True),
            ("local_http", ["zsh", "-lc", f"curl -I -sS {base_url}/admin/login | head -n 1"], True),
        ]

    results: list[dict[str, object]] = []
    for name, command, required in commands:
        code, stdout, stderr = run_command(command)
        results.append(
            {
                "name": name,
                "command": " ".join(command),
                "ok": code == 0,
                "required": required,
                "stdout": stdout,
                "stderr": stderr,
                "exit_code": code,
            }
        )
    return results


def cmd_verify(args: argparse.Namespace) -> int:
    results = verify_checks(
        remote=args.remote,
        user=args.user,
        host=args.host,
        port=args.port,
        base_url=args.base_url,
    )
    ok = all(result["ok"] or not result["required"] for result in results)

    if args.json:
        print(json.dumps({"ok": ok, "remote": args.remote, "results": results}, ensure_ascii=False, indent=2))
        return 0 if ok else 1

    scope = f"{args.user}@{args.host}" if args.remote else "local machine"
    print(f"test-env runtime verify target: {scope}")
    print("")
    for result in results:
        status = "ok" if result["ok"] else "fail"
        print(f"[{status}] {result['name']}")
        print(f"  command: {result['command']}")
        if result["stdout"]:
            print(f"  stdout: {result['stdout']}")
        if result["stderr"]:
            print(f"  stderr: {result['stderr']}")
        print("")
    return 0 if ok else 1


def cmd_deploy(args: argparse.Namespace) -> int:
    dirty_entries = git_status_porcelain()
    if dirty_entries and not args.allow_dirty:
        raise SystemExit(
            "refusing test-env deploy from a dirty worktree; commit/stash changes first or rerun with --allow-dirty"
        )

    targets = resolve_sync_targets(args.paths, args.app_dir)
    manifest_path = resolve_manifest_path(args.manifest_out)
    previous_pid, previous_state = read_remote_service_state(args.user, args.host)

    commands: list[list[str]] = []
    for _local_path, remote_path in targets:
        commands.append(
            ssh_command(args.user, args.host, f"mkdir -p {shlex.quote(str(remote_path.parent))}")
        )
    for local_path, remote_path in targets:
        commands.append(["rsync", "-avz", str(local_path), f"{args.user}@{args.host}:{remote_path}"])
    if args.npm_install:
        commands.append(ssh_command(args.user, args.host, remote_cd_command(args.app_dir, "npm install")))
    commands.append(ssh_command(args.user, args.host, remote_cd_command(args.app_dir, "npm run build")))
    if previous_pid <= 0:
        raise SystemExit(
            f"enjine-test is not running (pid={previous_pid}, state={previous_state}); root-side restart is required"
        )
    commands.append(ssh_command(args.user, args.host, f"kill {previous_pid}"))

    if args.dry_run:
        payload = {
            "ok": True,
            "host": args.host,
            "user": args.user,
            "app_dir": args.app_dir,
            "branch": current_branch(),
            "commit": current_commit(),
            "allow_dirty": args.allow_dirty,
            "dirty_entries": dirty_entries,
            "manifest_out": str(manifest_path),
            "paths": [str(path.relative_to(repo_root())) for path, _remote_path in targets],
            "previous_pid": previous_pid,
            "previous_state": previous_state,
            "commands": [" ".join(command) for command in commands],
        }
        if args.json:
            print(json.dumps(payload, ensure_ascii=False, indent=2))
            return 0

        print(f"test-env deploy target: {args.user}@{args.host}:{args.app_dir}")
        print(f"source git: branch={payload['branch']} commit={payload['commit']}")
        if dirty_entries:
            print("worktree: DIRTY (override enabled)")
        print(f"manifest: {payload['manifest_out']}")
        print(f"current service: pid={previous_pid} state={previous_state}")
        print("")
        for command in payload["commands"]:
            print(command)
        return 0

    for command in commands:
        code, stdout, stderr = run_command(command)
        if code != 0:
            raise SystemExit(stderr or stdout or f"command failed: {' '.join(command)}")

    current_pid, current_state = wait_for_restarted_service(
        args.user,
        args.host,
        previous_pid=previous_pid,
        timeout_seconds=args.timeout_seconds,
    )

    verify_result: dict[str, object] | None = None
    if not args.skip_verify:
        verify_checks_result = verify_checks(
            remote=True,
            user=args.user,
            host=args.host,
            port=args.port,
            base_url=args.base_url,
        )
        verify_ok = all(result["ok"] or not result["required"] for result in verify_checks_result)
        verify_result = {"ok": verify_ok, "results": verify_checks_result}
        if not verify_ok:
            if args.json:
                print(
                    json.dumps(
                        {
                            "ok": False,
                            "host": args.host,
                            "user": args.user,
                            "paths": [str(path.relative_to(repo_root())) for path, _ in targets],
                            "previous_pid": previous_pid,
                            "current_pid": current_pid,
                            "current_state": current_state,
                            "verify": verify_result,
                        },
                        ensure_ascii=False,
                        indent=2,
                    )
                )
            return 1

    payload = {
        "ok": True,
        "deployed_at": datetime.now().isoformat(timespec="seconds"),
        "host": args.host,
        "user": args.user,
        "app_dir": args.app_dir,
        "branch": current_branch(),
        "commit": current_commit(),
        "allow_dirty": args.allow_dirty,
        "dirty_entries": dirty_entries,
        "manifest_out": str(manifest_path),
        "paths": [str(path.relative_to(repo_root())) for path, _ in targets],
        "previous_pid": previous_pid,
        "previous_state": previous_state,
        "current_pid": current_pid,
        "current_state": current_state,
        "verify": verify_result,
    }
    write_manifest(manifest_path, payload)
    if args.json:
        print(json.dumps(payload, ensure_ascii=False, indent=2))
        return 0

    print(f"test-env deploy target: {args.user}@{args.host}:{args.app_dir}")
    print(f"source git: branch={payload['branch']} commit={payload['commit']}")
    if dirty_entries:
        print("worktree: DIRTY (override enabled)")
    print(f"manifest: {payload['manifest_out']}")
    print(f"synced files: {', '.join(payload['paths'])}")
    print(f"cutover: pid {previous_pid} -> {current_pid} ({current_state})")
    if verify_result:
        print(f"verify: {'ok' if verify_result['ok'] else 'fail'}")
    return 0


def build_handoff_text(for_armando: bool, user: str, host: str, port: int) -> str:
    commit = current_commit()
    repo_dir = DEFAULT_APP_DIR
    unit_path = f"{repo_dir}/ops/systemd/enjine-test.service"
    launcher_path = f"{repo_dir}/scripts/deploy/start-test-env.sh"

    prefix = "<@1476868135020662887>\n" if for_armando else ""
    lines = [
        f"{prefix}43-10 の root 作業 handoff。repo 側の準備は commit `{commit}` まで反映済み。",
        "",
        "対象:",
        f"- {unit_path}",
        f"- {launcher_path}",
        "",
        "root 作業:",
        f"1. sudo cp {unit_path} /etc/systemd/system/enjine-test.service",
        "2. sudo systemctl daemon-reload",
        "3. sudo systemctl enable enjine-test",
        "4. sudo systemctl restart enjine-test",
        "5. sudo systemctl status enjine-test --no-pager",
        f"6. sudo ss -ltnp | grep {port}",
        "",
        "旧 root PM2 listener が残る場合だけ:",
        "sudo -H pm2 describe enjine-test",
        "sudo -H pm2 delete enjine-test",
        "",
        "期待値:",
        f"- {port} の owner が enjine_deployer",
        "- systemd が active (running)",
        "- /admin/login が 200",
    ]
    if for_armando:
        lines.append("終わったら <@1481222096410513408> にメンションで結果を返してくれ。")
    else:
        lines.extend(
            [
                "",
                f"remote target: {user}@{host}",
            ]
        )
    return "\n".join(lines)


def cmd_handoff(args: argparse.Namespace) -> int:
    body = build_handoff_text(
        for_armando=args.for_armando,
        user=args.user,
        host=args.host,
        port=args.port,
    )
    if args.json:
        print(
            json.dumps(
                {
                    "for_armando": args.for_armando,
                    "host": args.host,
                    "user": args.user,
                    "port": args.port,
                    "message": body,
                },
                ensure_ascii=False,
                indent=2,
            )
        )
        return 0

    print(body)
    return 0


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()

    if args.command == "help":
        return cmd_help()
    if args.command == "deploy":
        return cmd_deploy(args)
    if args.command == "verify":
        return cmd_verify(args)
    if args.command == "handoff":
        return cmd_handoff(args)

    parser.error(f"unknown command: {args.command}")
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
