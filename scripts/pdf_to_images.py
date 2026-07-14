#!/usr/bin/env python3
"""Convert the two scanned chess books into 200 DPI PNG pages.

The environment already provides Poppler's ``pdftoppm`` binary, which is more
reliable here than depending on a Python-only PDF renderer.
"""

from __future__ import annotations

import argparse
import subprocess
from pathlib import Path


BOOKS = {
    "11897264": "p64",
    "11897265": "p65",
}


def convert_pdf(pdf_path: Path, output_dir: Path, prefix: str, dpi: int) -> None:
    output_dir.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        ["pdftoppm", "-png", "-r", str(dpi), str(pdf_path), str(output_dir / prefix)],
        check=True,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Convert scanned PDF books to PNG pages.")
    parser.add_argument("--pdf-dir", type=Path, default=Path("pdf"))
    parser.add_argument("--out-dir", type=Path, default=Path("extracted/images"))
    parser.add_argument("--dpi", type=int, default=200)
    args = parser.parse_args()

    for volume, prefix in BOOKS.items():
        convert_pdf(args.pdf_dir / f"{volume}.pdf", args.out_dir, prefix, args.dpi)

    page_count = len(list(args.out_dir.glob("*.png")))
    print(f"Converted {page_count} PNG pages into {args.out_dir}")


if __name__ == "__main__":
    main()
