#!/usr/bin/env python3
"""Append lower-book puzzles to extractedPuzzles.ts"""
import json

LOWER_JSON = "/tmp/lower_app_puzzles.json"
PUZZLE_TS = "/home/harrison/projects/Chess/src/data/extractedPuzzles.ts"

with open(LOWER_JSON) as f:
    puzzles = json.load(f)

# Read existing TS
with open(PUZZLE_TS) as f:
    content = f.read()

# Find the export line
export_marker = "extractedTacticPuzzles: ExtractedTacticPuzzle[]"
if export_marker not in content:
    print("ERROR: Can't find export marker")
    exit(1)

# Build the TS array entries
new_entries = []
for p in puzzles:
    new_entries.append(f"""  {{
    id: "{p['id']}",
    fen: "{p['fen']}",
    pgn: "{p['pgn']}",
    goal: "{p['goal']}",
    difficulty: "{p['difficulty']}",
  }},""")

new_block = "\n".join(new_entries)

# Find the start of the array
arr_start = content.find("extractedPuzzles:", content.find(export_marker))
arr_open = content.find("[", arr_start)
arr_close = content.rfind("]")

if arr_open < 0 or arr_close < 0:
    print("ERROR: Can't find array bounds")
    exit(1)

# Insert before the closing bracket
new_content = content[:arr_close] + "\n" + new_block + "\n" + content[arr_close:]

with open(PUZZLE_TS, "w") as f:
    f.write(new_content)

# Count
import re
total_matches = len(re.findall(r'id: "(\d+)"', new_content))
print(f"Appended {len(puzzles)} puzzles")
print(f"Total puzzle entries now: ~{total_matches}")