#!/usr/bin/env python3
"""Append lower-book puzzles as TypeScript directly to extractedPuzzles.ts"""
import json

LOWER_JSON = "/tmp/lower_app_puzzles.json"
PUZZLE_TS = "/home/harrison/projects/Chess/src/data/extractedPuzzles.ts"

with open(LOWER_JSON) as f:
    puzzles = json.load(f)

with open(PUZZLE_TS) as f:
    content = f.read()

# Find closing of extractedTacticPuzzles array
arr_close = content.rfind("]")
if arr_close < 0:
    print("ERROR: Can't find array close")
    exit(1)

# Build TypeScript entries for lower-book puzzles
chapter_map = {
    "Ch.8 排局": "排局(Studies)",
    "Ch.9 引入": "引入(Decoying)",
    "Ch.10 双击": "双击(Double Attack)",
    "Ch.11 引离": "引离(Deflection)",
    "Ch.12 中途拦截": "中途拦截(Interference)",
    "Ch.13 消除保护": "消除保护(Removing Defender)",
    "Ch.14 底线弱点": "底线弱点(Back Rank)",
}

goal_map = {
    "#": '"mate"',
    "+-": '"whiteWinning"',
    "-+": '"blackWinning"',
    "=": '"draw"',
}

lines = []
for p in puzzles:
    pid = p["id"]
    fen = p["fen"]
    pgn = p["pgn"]
    goal = p["goal"]
    ch = p["chapter"]
    ch_label = chapter_map.get(ch, ch)
    
    # First move = first token of PGN (strip move number prefix)
    import re as re_mod
    first_move = pgn.split()[0] if pgn else ""
    first_move = re_mod.sub(r'^\d+\.+', '', first_move).strip()
    
    lines.append(f"  {{")
    lines.append(f'    id: "{pid}",')
    lines.append(f'    title: `下册·{ch_label}·#{pid}`,')
    lines.append(f'    category: "{ch_label}",')
    lines.append(f'    fen: "{fen}",')
    lines.append(f'    solution: "{pgn}",')
    lines.append(f'    hint: "",')
    lines.append(f'    explanation: "",')
    lines.append(f"    difficulty: 2 as const,")
    lines.append(f'    metricFocus: "tacticsRecognition",')
    lines.append(f"    idealTimeSec: 120,")
    lines.append(f'    source: `下册·{ch_label}·(#${pid})`,')
    lines.append(f'    sourceBook: "下册",')
    lines.append(f'    chapter: "{ch_label}",')
    lines.append(f"    sourcePuzzleNumber: {p['spn']},")
    lines.append(f"    pageInPdf: {p.get('page', 0)},")
    lines.append(f"  }},")

new_block = "\n".join(lines)

# Insert before closing bracket
new_content = content[:arr_close] + "\n" + new_block + "\n" + content[arr_close:]

with open(PUZZLE_TS, "w") as f:
    f.write(new_content)

print(f"✅ Appended {len(puzzles)} puzzles to extractedPuzzles.ts")
print(f"Total puzzles now: 316 + {len(puzzles)} = {316 + len(puzzles)}")

# Also update test
TEST_TS = "/home/harrison/projects/Chess/src/data/extractedPuzzles.test.ts"
with open(TEST_TS) as f:
    test_content = f.read()

# Update the expected count
import re
# Find count assertions
new_total = 316 + len(puzzles)
test_content = re.sub(
    r'const TOTAL_PUZZLES = \d+',
    f'const TOTAL_PUZZLES = {new_total}',
    test_content
)

with open(TEST_TS, "w") as f:
    f.write(test_content)

print(f"✅ Updated test expected count to {new_total}")