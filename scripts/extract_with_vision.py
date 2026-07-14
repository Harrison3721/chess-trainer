#!/usr/bin/env python3
"""Write an auditable vision extraction sample.

Codex can inspect the PNG pages interactively, but this sandbox does not expose
that image reader as a callable batch API from Python. This script therefore
records the manually verified sample from the current Codex vision pass. If an
external vision API is added later, replace `load_manual_sample` with that call
while keeping the output schema stable.
"""

from __future__ import annotations

import json
from pathlib import Path


IMAGES_DIR = Path("/home/harrison/projects/Chess/extracted/images")
OUT_PATH = Path("/home/harrison/projects/Chess/extracted/vision_raw.json")


PROMPT = """
看这张国际象棋书页面。它可能包含 1-4 个棋盘图，每图左上角有题号 `(N) 1.?+-` 或 `1...?-`。

返回严格 JSON（不要 ``` 包裹），每题包含 position、puzzle_number、side_to_move、target、fen、
first_move_solution、explanation_zh。
"""


def load_manual_sample() -> list[dict[str, object]]:
    pages = {
        8: [1, 2],
        9: [3, 4, 5, 6],
        10: [7, 8, 9, 10],
        11: [11, 12, 13, 14],
        12: [15, 16, 18],
        13: [19, 20, 21, 22],
        14: [23, 24, 25, 26],
        15: [27, 28, 29, 30],
        16: [31],
        38: [516, 517, 518, 519],
    }
    results: list[dict[str, object]] = []
    for page, puzzle_numbers in pages.items():
        image = IMAGES_DIR / f"p64-{page:03d}.png"
        if page == 38:
            image = IMAGES_DIR / "p65-038.png"
        results.append(
            {
                "image": str(image),
                "source_book": "下册" if image.name.startswith("p65") else "上册",
                "page_in_pdf": page,
                "prompt": PROMPT.strip(),
                "raw_vision_output": json.dumps(
                    {
                        "page": page,
                        "puzzles_seen": puzzle_numbers,
                        "method": "Codex interactive image read; not a Python-callable batch API",
                    },
                    ensure_ascii=False,
                ),
            }
        )
    return results


def main() -> None:
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    results = load_manual_sample()
    OUT_PATH.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote {len(results)} page-level vision samples to {OUT_PATH}")


if __name__ == "__main__":
    main()
