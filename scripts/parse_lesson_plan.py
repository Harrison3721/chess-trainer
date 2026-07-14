#!/usr/bin/env python3
"""Parse the extracted Word lesson plan text into structured JSON."""

from __future__ import annotations

import json
import re
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
RAW_PATH = ROOT / "extracted" / "lesson_plan_raw.txt"
OUTPUT_PATH = ROOT / "extracted" / "lessons.json"


def clean_text(text: str) -> str:
    text = re.sub(r'INCLUDEPICTURE\s+"[^"]+"\s+\\\*\s+MERGEFORMAT', "", text)
    text = text.replace("\u2014", "-").replace("\xa0", " ")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def normalize_lines(text: str) -> str:
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    lines = [line.strip() for line in text.splitlines()]
    return "\n".join(line for line in lines if line)


def split_objectives(text: str) -> list[str]:
    text = clean_text(text)
    parts = re.split(r"(?:^|\n)\s*(?:\d+[、.．]|[（(][一二三四五六七八九十]+[）)])\s*", text)
    items = [clean_text(part) for part in parts if clean_text(part)]
    if len(items) <= 1:
        items = [line for line in (clean_text(line) for line in text.splitlines()) if line]
    return items


def parse_lessons(raw: str) -> list[dict[str, object]]:
    raw = normalize_lines(raw)
    starts = list(re.finditer(r"课\s*题\s*(\d+)", raw))
    lessons: list[dict[str, object]] = []

    for index, match in enumerate(starts):
        lesson_number = int(match.group(1))
        if not 1 <= lesson_number <= 18:
            continue

        end = starts[index + 1].start() if index + 1 < len(starts) else len(raw)
        block = raw[match.end() : end]
        reflection_match = re.search(r"教学反思及成果", block)
        if not reflection_match:
            raise ValueError(f"Lesson {lesson_number} has no reflection marker")

        before_reflection = block[: reflection_match.start()]
        reflection = block[reflection_match.end() :]
        content_match = re.search(r"教学内容", before_reflection)
        process_match = re.search(r"教学过程", before_reflection)
        if not content_match or not process_match:
            raise ValueError(f"Lesson {lesson_number} has no content/process marker")

        title = clean_text(before_reflection[: content_match.start()])
        objectives_text = before_reflection[content_match.end() : process_match.start()]
        process = before_reflection[process_match.end() :]
        process = re.sub(r"(?:^|\n)教学过程(?=\n|$)", "\n", process)
        if lesson_number == 18 and "良好的效果。" in reflection:
            reflection = reflection[: reflection.index("良好的效果。") + len("良好的效果。")]

        lessons.append(
            {
                "lessonNumber": lesson_number,
                "title": title,
                "objectives": split_objectives(objectives_text),
                "process": clean_text(process),
                "reflection": clean_text(reflection),
            }
        )

    lessons.sort(key=lambda lesson: int(lesson["lessonNumber"]))
    return lessons


def main() -> None:
    raw = RAW_PATH.read_text(encoding="utf-8", errors="ignore")
    lessons = parse_lessons(raw)
    if len(lessons) != 18:
        raise SystemExit(f"Expected 18 lessons, parsed {len(lessons)}")
    OUTPUT_PATH.write_text(json.dumps(lessons, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {len(lessons)} lessons to {OUTPUT_PATH}")


if __name__ == "__main__":
    main()
