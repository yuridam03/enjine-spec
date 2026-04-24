#!/usr/bin/env python3

from __future__ import annotations

import argparse
import subprocess
from pathlib import Path


def repo_root() -> Path:
    return Path(__file__).resolve().parents[2]


def legacy_script(name: str) -> Path:
    return repo_root() / "scripts" / "legacy" / name


def add_common_args(parser: argparse.ArgumentParser, *, default_out_dir: str) -> None:
    parser.add_argument("--source-dir", default="tmp/legacy-export-full", help="Legacy export root. Default: %(default)s")
    parser.add_argument("--out-dir", default=default_out_dir, help="Artifact output directory. Default: %(default)s")
    parser.add_argument("--sample-limit", type=int, default=100, help="Sample size for artifact slices. Default: %(default)s")
    parser.add_argument("--current-companies-json", help="Use a local current companies JSON snapshot instead of Supabase.")
    parser.add_argument("--env-file", help="Repo-relative env file for Supabase credentials.")
    parser.add_argument("--no-db", action="store_true", help="Skip DB reads and run against legacy source only.")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="scripts/acp/acpctl company-audit",
        description="Canonical ACP entrypoint for company structured audit / triage / suite scripts.",
    )
    subparsers = parser.add_subparsers(dest="command", required=True)

    subparsers.add_parser("help", help="Show the canonical command set and examples.")

    coverage = subparsers.add_parser("coverage", help="Run coverage + baseline audit.")
    add_common_args(coverage, default_out_dir="tmp/task8-3-company-structured-audit")

    triage = subparsers.add_parser("triage", help="Run source-missing triage.")
    add_common_args(triage, default_out_dir="tmp/task8-6-company-source-missing-triage")

    suite = subparsers.add_parser("suite", help="Run the aggregate audit suite.")
    add_common_args(suite, default_out_dir="tmp/task8-10-company-structured-audit-suite")

    return parser


def node_command(script_path: Path, args: argparse.Namespace) -> list[str]:
    command = ["node", str(script_path)]

    if getattr(args, "source_dir", None):
        command.extend(["--source-dir", args.source_dir])
    if getattr(args, "out_dir", None):
        command.extend(["--out-dir", args.out_dir])
    if getattr(args, "sample_limit", None) is not None:
        command.extend(["--sample-limit", str(args.sample_limit)])
    if getattr(args, "current_companies_json", None):
        command.extend(["--current-companies-json", args.current_companies_json])
    if getattr(args, "env_file", None):
        command.extend(["--env-file", args.env_file])
    if getattr(args, "no_db", False):
        command.append("--no-db")

    return command


def print_help() -> int:
    lines = [
        "company structured audit",
        "",
        "available commands:",
        "  - scripts/acp/acpctl company-audit coverage --env-file tmp/task67-remote.env",
        "  - scripts/acp/acpctl company-audit triage --env-file tmp/task67-remote.env",
        "  - scripts/acp/acpctl company-audit suite --env-file tmp/task67-remote.env",
        "",
        "defaults:",
        "  - source-dir: tmp/legacy-export-full",
        "  - coverage out-dir: tmp/task8-3-company-structured-audit",
        "  - triage out-dir: tmp/task8-6-company-source-missing-triage",
        "  - suite out-dir: tmp/task8-10-company-structured-audit-suite",
        "",
        "notes:",
        "  - use --env-file when reading current companies from Supabase",
        "  - use --current-companies-json for offline or snapshot-only review",
        "  - use --no-db when you only want legacy-side artifacts",
        "",
        "raw scripts:",
        f"  - {legacy_script('audit_company_structured_fields.mjs')}",
        f"  - {legacy_script('triage_company_source_missing.mjs')}",
        f"  - {legacy_script('run_company_structured_audit_suite.mjs')}",
    ]
    print("\n".join(lines))
    return 0


def run_node(script_name: str, args: argparse.Namespace) -> int:
    command = node_command(legacy_script(script_name), args)
    completed = subprocess.run(command, cwd=repo_root())
    return completed.returncode


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()

    if args.command == "help":
        return print_help()
    if args.command == "coverage":
        return run_node("audit_company_structured_fields.mjs", args)
    if args.command == "triage":
        return run_node("triage_company_source_missing.mjs", args)
    if args.command == "suite":
        return run_node("run_company_structured_audit_suite.mjs", args)

    parser.error(f"unknown command: {args.command}")
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
