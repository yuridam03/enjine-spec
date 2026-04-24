#!/usr/bin/env python3

from __future__ import annotations

import argparse
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable


ROOT = Path(__file__).resolve().parents[2]
PLANS_DIR = ROOT / "docs" / "plans"
STOP_WORDS = {
    "task",
    "plan",
    "phase",
    "docs",
    "doc",
    "the",
    "and",
    "for",
    "with",
    "from",
    "that",
    "this",
}


@dataclass
class PlanCandidate:
    path: Path
    score: int
    reasons: list[str]


def tokenize(text: str) -> list[str]:
    parts = re.split(r"[^0-9A-Za-z\u3040-\u30ff\u3400-\u9fff]+", text.lower())
    return [part for part in parts if len(part) >= 2 and part not in STOP_WORDS]


def heading_text(path: Path) -> str:
    try:
        with path.open("r", encoding="utf-8") as handle:
            for line in handle:
                stripped = line.strip()
                if stripped.startswith("#"):
                    return stripped.lstrip("#").strip()
    except OSError:
        return ""
    return ""


def file_text(path: Path) -> str:
    try:
        return path.read_text(encoding="utf-8")
    except OSError:
        return ""


def score_candidate(path: Path, query_tokens: list[str], raw_query: str) -> PlanCandidate:
    filename = path.stem.lower()
    heading = heading_text(path).lower()
    score = 0
    reasons: list[str] = []

    for token in query_tokens:
        if token in filename:
            score += 5
            reasons.append(f"filename:{token}")
        if heading and token in heading:
            score += 4
            reasons.append(f"heading:{token}")

    digit_groups = re.findall(r"\d+(?:-\d+)?", raw_query)
    for group in digit_groups:
        if group in filename:
            score += 6
            reasons.append(f"id:{group}")

    return PlanCandidate(path=path, score=score, reasons=reasons)


def extract_plan_references(path: Path) -> list[Path]:
    text = file_text(path)
    matches = re.findall(r"docs/plans/[A-Za-z0-9_.\-]+\.md", text)
    references: list[Path] = []
    for match in matches:
        ref_path = ROOT / match
        if ref_path.exists() and ref_path not in references and ref_path != path:
            references.append(ref_path)
    return references


def merge_candidate(
    buckets: dict[Path, PlanCandidate],
    path: Path,
    score: int,
    reason: str,
) -> None:
    existing = buckets.get(path)
    if existing is None:
        buckets[path] = PlanCandidate(path=path, score=score, reasons=[reason])
        return

    existing.score += score
    if reason not in existing.reasons:
        existing.reasons.append(reason)


def expand_references(
    buckets: dict[Path, PlanCandidate],
    seeds: Iterable[PlanCandidate],
) -> None:
    for candidate in seeds:
        for ref_path in extract_plan_references(candidate.path):
            merge_candidate(
                buckets,
                ref_path,
                3,
                f"linked-from:{candidate.path.stem}",
            )


def main() -> int:
    parser = argparse.ArgumentParser(
        prog="scripts/acp/acpctl find-plans",
        description="Rank likely relevant plan files from docs/plans/ for a task or free-text query.",
        epilog=(
            "Examples:\n"
            "  scripts/acp/acpctl find-plans --task-text \"44-1 Sentry SDK導入\"\n"
            "  scripts/acp/acpctl find-plans --task-text \"performance optimization unread count\" --limit 8"
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("--task-text", required=True, help="Task title, free-text request, or task number.")
    parser.add_argument("--limit", type=int, default=5, help="Maximum number of plan candidates to print.")
    args = parser.parse_args()

    query_tokens = tokenize(args.task_text)
    candidate_map: dict[Path, PlanCandidate] = {}

    for path in sorted(PLANS_DIR.glob("*.md")):
        if path.name == "lessons.md":
            continue
        candidate = score_candidate(path, query_tokens, args.task_text.lower())
        if candidate.score > 0:
            candidate_map[path] = candidate

    primary_candidates = sorted(candidate_map.values(), key=lambda item: (-item.score, item.path.name))
    expand_references(candidate_map, primary_candidates[: args.limit])

    candidates = sorted(candidate_map.values(), key=lambda item: (-item.score, item.path.name))
    candidates.sort(key=lambda item: (-item.score, item.path.name))
    for candidate in candidates[: args.limit]:
        reason_text = ", ".join(candidate.reasons[:4])
        print(f"{candidate.path.relative_to(ROOT)}\tscore={candidate.score}\t{reason_text}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
