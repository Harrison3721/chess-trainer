#!/usr/bin/env python3
"""Validate extracted puzzle FENs and first moves with chess.js."""

from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path


ROOT = Path("/home/harrison/projects/Chess")
DATA_FILE = ROOT / "src/data/extractedPuzzles.ts"
OUT_FILE = ROOT / "extracted/fen_validation.json"


def extract_entries() -> list[dict[str, str]]:
    text = DATA_FILE.read_text(encoding="utf-8")
    object_pattern = re.compile(
        r"id: '([^']+)'.*?category: '([^']+)'.*?fen: '([^']+)'.*?solution: '([^']+)'",
        re.DOTALL,
    )
    entries = [
        {"id": match[0], "category": match[1], "fen": match[2], "solution": match[3]}
        for match in object_pattern.findall(text)
    ]
    call_pattern = re.compile(r"makeMateInOne\((\d+),\s*(\d+),\s*'([^']+)',\s*'([^']+)'\)")
    entries.extend(
        {
            "id": f"ext-mate1-p{match[1]}-n{match[0]}",
            "category": "一步将死",
            "fen": match[2],
            "solution": match[3],
        }
        for match in call_pattern.findall(text)
    )
    return entries


def validate(entries: list[dict[str, str]]) -> list[dict[str, object]]:
    node_script = """
const { Chess, validateFen } = require('chess.js');
const entries = JSON.parse(process.argv[1]);
const directMate = new Set(['一步将死', '底线将死', '闷杀', '后象配合将死', '车马配合将死']);
const out = entries.map((entry) => {
  const fenResult = validateFen(entry.fen);
  const result = { ...entry, fenOk: fenResult.ok, legalSolution: false, checkmateAfter: false, failed: false };
  if (!fenResult.ok) {
    result.error = fenResult.error;
    result.failed = true;
    return result;
  }
  const chess = new Chess(entry.fen);
  const move = chess.move(entry.solution);
  result.legalSolution = Boolean(move);
  result.checkmateAfter = move ? chess.isCheckmate() : false;
  result.failed = !result.legalSolution || (directMate.has(entry.category) && !result.checkmateAfter);
  return result;
});
console.log(JSON.stringify(out, null, 2));
"""
    completed = subprocess.run(
        ["node", "-e", node_script, json.dumps(entries, ensure_ascii=False)],
        cwd=ROOT,
        check=True,
        text=True,
        capture_output=True,
    )
    return json.loads(completed.stdout)


def main() -> None:
    entries = extract_entries()
    results = validate(entries)
    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    OUT_FILE.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    failed = [item for item in results if item["failed"]]
    print(f"Validated {len(results)} FENs; failed={len(failed)}; wrote {OUT_FILE}")
    if failed:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
