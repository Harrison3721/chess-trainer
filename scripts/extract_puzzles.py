#!/usr/bin/env python3
"""Record the current scanned-book extraction status.

This project does not have a deterministic chess-diagram OCR pipeline yet. The
script therefore writes an auditable JSON report with the pages that were
visually checked and the first manually verified diagram sample, instead of
pretending that all diagrams can be extracted automatically.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path


VISUAL_SAMPLES = [
    {
        "source_book": "上册",
        "volume": "11897264",
        "page_image": "pdf/pages_64/p64-006.png",
        "status": "readable_not_a_puzzle_page",
        "notes": "The requested validation image is a foreword page and contains no board.",
    },
    {
        "source_book": "上册",
        "volume": "11897264",
        "chapter": "二步杀",
        "chapter_en": "Mate in two",
        "puzzle_number": 84,
        "page_in_pdf": 30,
        "side_to_move": "black",
        "target": "2-mate",
        "fen": "3RQ3/pp3pk1/6p1/2q3Pp/6bK/1Pr5/P5PP/7R b - - 0 1",
        "candidate_first_move": "Qf2+",
        "image_path": "pdf/pages_64/p64-030.png",
        "status": "manual_visual_sample",
    },
]


def main() -> None:
    parser = argparse.ArgumentParser(description="Write scanned puzzle extraction status JSON.")
    parser.add_argument("--out", type=Path, default=Path("extracted/extracted_puzzles.json"))
    args = parser.parse_args()

    args.out.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "method": "manual_visual_validation_plus_structured_app_seed",
        "warning": "Full automatic diagram OCR is not implemented in this round.",
        "samples": VISUAL_SAMPLES,
    }
    args.out.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote {args.out}")


if __name__ == "__main__":
    main()
