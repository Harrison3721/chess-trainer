#!/usr/bin/env python3
"""Ingest validated lower-book puzzles into App format."""
import json

IN_VALIDATED = "/tmp/lower_validated_v2.json"
OUT_FILE = "/tmp/lower_app_puzzles.json"

data = json.load(open(IN_VALIDATED))

# Deduplicate: keep first occurrence per spn
seen = set()
unique = []
for d in data:
    if d["spn"] not in seen:
        seen.add(d["spn"])
        unique.append(d)

print(f"Total validated: {len(data)}")
print(f"Unique spns: {len(unique)}")

# Convert to App format
# App expects: {id: string, fen: string, pgn: string, goal: string, difficulty: string}
# Where goal is:
#   '#' = mate
#   '+-' = white winning
#   '-+' = black winning  
#   '=' = draw
# difficulty: 'novice','intermediate','advanced','expert'

goal_map = {
    "Ch.8 排局": "=",  # studies/endgames
    "Ch.9 引入": "#",  # decoying → mate
    "Ch.10 双击": "+-",  # double attack
    "Ch.11 引离": "+-",  # deflection
    "Ch.12 中途拦截": "+-",  # interference
    "Ch.13 消除保护": "+-",  # removing defender
    "Ch.14 底线弱点": "#",  # back rank mate
}

diff_map = {
    "Ch.8 排局": "expert",  # studies are hard
    "Ch.9 引入": "intermediate",
    "Ch.10 双击": "intermediate",
    "Ch.11 引离": "advanced",
    "Ch.12 中途拦截": "advanced",
    "Ch.13 消除保护": "intermediate",
    "Ch.14 底线弱点": "intermediate",
}

app_entries = []
for idx, d in enumerate(unique):
    spn = d["spn"]
    fen = d["fen"]
    pgn = d["pgn"]
    ch = d["chapter"]
    app_entries.append({
        "id": str(317 + idx),
        "fen": fen,
        "pgn": pgn,
        "goal": goal_map.get(ch, "+-"),
        "difficulty": diff_map.get(ch, "intermediate"),
        "source": "lower_book_v2",
        "chapter": ch,
        "spn": spn
    })

app_entries.sort(key=lambda x: x["spn"])

with open(OUT_FILE, "w") as f:
    json.dump(app_entries, f, ensure_ascii=False, indent=2)

print(f"Written {len(app_entries)} puzzles to {OUT_FILE}")

# Per chapter
from collections import Counter
ch_counts = Counter(d["chapter"] for d in app_entries)
for ch, n in sorted(ch_counts.items()):
    print(f"  {ch}: {n}")