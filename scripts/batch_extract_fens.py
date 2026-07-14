#!/usr/bin/env python3
"""Batch extract chess diagram FENs with chess_diagram_to_fen.

The script can work from an already extracted image directory, which is faster
for this repository, or from a PDF by delegating conversion to the model repo.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable


ROOT = Path(__file__).resolve().parents[1]
MODEL_ROOT = Path("/tmp/chess_diagram_to_fen")
DEFAULT_IMAGES_DIR = ROOT / "extracted" / "images"
DEFAULT_OUTPUT = ROOT / "extracted" / "extracted_puzzles.json"


@dataclass(frozen=True)
class ChapterRange:
    source_book: str
    chapter: str
    chapter_en: str
    start: int
    end: int
    target: str


CHAPTERS = [
    ChapterRange("上册", "一步杀", "Mate in one", 6, 14, "1-mate"),
    ChapterRange("上册", "二步杀", "Mate in two", 15, 30, "2-mate"),
    ChapterRange("上册", "三步杀", "Mate in three", 31, 46, "3-mate"),
    ChapterRange("上册", "四步杀", "Mate in four", 47, 63, "4-mate"),
    ChapterRange("上册", "f2/h7 弃子", "f2/h7 sacrifice", 64, 78, "sacrifice"),
    ChapterRange("上册", "h7 弃子", "h7 sacrifice", 79, 95, "sacrifice"),
    ChapterRange("上册", "排局二步杀", "Composed mate in two", 96, 111, "2-mate"),
    ChapterRange("下册", "排局", "Compositions", 6, 21, "composition"),
    ChapterRange("下册", "引入", "Decoy", 22, 37, "decoy"),
    ChapterRange("下册", "双击", "Double attack", 38, 53, "double-attack"),
    ChapterRange("下册", "引离", "Deflection", 54, 69, "deflection"),
    ChapterRange("下册", "中途拦截", "Interference", 70, 80, "interference"),
    ChapterRange("下册", "消除保护", "Remove the guard", 81, 93, "remove-guard"),
    ChapterRange("下册", "底线弱点", "Back rank weakness", 94, 105, "back-rank"),
]


def page_source_book(image_path: Path, pdf_path: Path | None) -> str:
    probe = f"{image_path.name} {pdf_path.name if pdf_path else ''}"
    if "p65" in probe or "11897265" in probe:
        return "下册"
    return "上册"


def chapter_for(source_book: str, page: int) -> ChapterRange | None:
    for chapter in CHAPTERS:
        if chapter.source_book == source_book and chapter.start <= page <= chapter.end:
            return chapter
    return None


def page_number(path: Path) -> int | None:
    match = re.search(r"p(?:64|65)-(\d+)", path.name)
    if match:
        return int(match.group(1))
    match = re.search(r"page[_-]?(\d+)", path.stem, re.IGNORECASE)
    return int(match.group(1)) if match else None


def convert_pdf(pdf_path: Path, start_page: int | None, last_page: int | None) -> list[Path]:
    sys.path.insert(0, str(MODEL_ROOT))
    from utils.pdf_to_images import save_pdf_images  # type: ignore

    temp_dir = Path(tempfile.mkdtemp(prefix="chess_pdf_pages_"))
    save_pdf_images(str(pdf_path), str(temp_dir), start_page, last_page)
    return sorted(temp_dir.glob("*.jpg"))


def image_paths(images_dir: Path, pdf_path: Path | None, start_page: int | None, last_page: int | None) -> list[Path]:
    if not images_dir.exists():
        if not pdf_path:
            raise FileNotFoundError(f"{images_dir} does not exist and no PDF was provided")
        return convert_pdf(pdf_path, start_page, last_page)

    paths = sorted(images_dir.glob("*.png")) + sorted(images_dir.glob("*.jpg"))
    selected = []
    for path in paths:
        page = page_number(path)
        if page is None:
            continue
        source_book = page_source_book(path, pdf_path)
        if pdf_path and "11897265" in pdf_path.name and source_book != "下册":
            continue
        if pdf_path and "11897264" in pdf_path.name and source_book != "上册":
            continue
        if start_page is not None and page < start_page:
            continue
        if last_page is not None and page > last_page:
            continue
        selected.append(path.resolve())
    return selected


def normalize_board_fen(raw_fen: str, side_to_move: str) -> str:
    board = raw_fen.replace("-", "/")
    active = "w" if side_to_move == "white" else "b"
    return f"{board} {active} - - 0 1"


def piece_count(board: str) -> int:
    return sum(1 for char in board if char.isalpha())


def kings_are_adjacent(board: str) -> bool:
    squares: dict[str, tuple[int, int]] = {}
    rows = board.split("/")
    for rank, row in enumerate(rows):
        file_index = 0
        for char in row:
            if char.isdigit():
                file_index += int(char)
            else:
                if char in "Kk":
                    squares[char] = (rank, file_index)
                file_index += 1
    if "K" not in squares or "k" not in squares:
        return True
    return max(abs(squares["K"][0] - squares["k"][0]), abs(squares["K"][1] - squares["k"][1])) <= 1


def basic_fen_ok(fen: str) -> bool:
    board = fen.split()[0]
    rows = board.split("/")
    if len(rows) != 8:
        return False
    if board == "8/8/8/8/8/8/8/8":
        return False
    if board.count("K") != 1 or board.count("k") != 1:
        return False
    if piece_count(board) > 32 or kings_are_adjacent(board):
        return False
    for row in rows:
        total = 0
        for char in row:
            if char.isdigit():
                total += int(char)
            elif char in "prbnkqPRBNKQ":
                total += 1
            else:
                return False
        if total != 8:
            return False
    return True


def chessjs_validate(fen: str) -> bool:
    script = "const { validateFen } = require('chess.js'); const r = validateFen(process.argv[1]); process.exit(r.ok ? 0 : 1)"
    try:
        result = subprocess.run(["node", "-e", script, fen], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except FileNotFoundError:
        return basic_fen_ok(fen)
    return result.returncode == 0


def load_model_tools():
    sys.path.insert(0, str(MODEL_ROOT))
    os.chdir(MODEL_ROOT)
    import cv2  # type: ignore
    from utils.chess_diagram_detector import board_detection  # type: ignore
    from utils.diagram2FEN import predict_fen  # type: ignore

    return cv2, board_detection, predict_fen


def extract(paths: Iterable[Path], pdf_path: Path | None, limit: int | None) -> list[dict[str, object]]:
    cv2, board_detection, predict_fen = load_model_tools()
    output = []
    source_numbers: dict[tuple[str, str], int] = {}

    for image_path in paths:
        page = page_number(image_path)
        if page is None:
            continue
        source_book = page_source_book(image_path, pdf_path)
        chapter = chapter_for(source_book, page)
        if not chapter:
            continue

        image = cv2.imread(str(image_path))
        if image is None:
            continue
        rois, _ = board_detection(image)
        for cell_index, roi in enumerate(rois, start=1):
            side_to_move = "white"
            fen = normalize_board_fen(predict_fen(roi), side_to_move)
            if not basic_fen_ok(fen) or not chessjs_validate(fen):
                continue

            key = (chapter.source_book, chapter.chapter)
            source_numbers[key] = source_numbers.get(key, 0) + 1
            output.append(
                {
                    "source_book": chapter.source_book,
                    "chapter": chapter.chapter,
                    "chapter_en": chapter.chapter_en,
                    "source_puzzle_number": source_numbers[key],
                    "page_in_pdf": page,
                    "cell_index": cell_index,
                    "side_to_move": side_to_move,
                    "target": chapter.target,
                    "fen": fen,
                    "solution": "",
                    "solution_status": "model-only",
                    "image_path": str(image_path),
                }
            )
            if limit and len(output) >= limit:
                return output
    return output


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--pdf", type=Path)
    parser.add_argument("--images-dir", type=Path, default=DEFAULT_IMAGES_DIR)
    parser.add_argument("--start-page", type=int)
    parser.add_argument("--last-page", type=int)
    parser.add_argument("--limit", type=int)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()

    output_path = args.output.resolve()
    paths = image_paths(args.images_dir.resolve(), args.pdf.resolve() if args.pdf else None, args.start_page, args.last_page)
    puzzles = extract(paths, args.pdf, args.limit)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(puzzles, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {len(puzzles)} puzzles to {output_path}")


if __name__ == "__main__":
    main()
