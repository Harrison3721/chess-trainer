#!/usr/bin/env python3
"""
Lower book batch driver — v2: brute-force spn identification.

Strategy:
1) chessvision gives us board FENs (page, cell_idx, board_str, fen)
2) For each valid FEN, try ALL answer PGNs until one legal walks
3) That identifies the spn
"""
import json
import glob
import os
import re
import subprocess
import sys

CV_DIR = "/tmp/cv_lower"
ANSWERS = "/home/harrison/projects/Chess/extracted/lower_book_answers.json"
OUT_CANDIDATES = "/tmp/lower_candidates_v2.json"
OUT_VALIDATED = "/tmp/lower_validated_v2.json"

def chapter_of(spn):
    if spn is None: return "unknown"
    if spn <= 456: return "Ch.8 排局"
    if spn <= 510: return "Ch.9 引入"
    if spn <= 566: return "Ch.10 双击"
    if spn <= 622: return "Ch.11 引离"
    if spn <= 670: return "Ch.12 中途拦截"
    if spn <= 726: return "Ch.13 消除保护"
    return "Ch.14 底线弱点"

def board_to_fen(board_str):
    ranks = board_str.split('-')
    assert len(ranks) == 8, f"Bad board string: {board_str}"
    fen = ''
    for r in ranks:
        empty = 0
        for c in r:
            if c == '0' or c == ' ':
                empty += 1
            else:
                if empty:
                    fen += str(empty)
                    empty = 0
                fen += c
        if empty:
            fen += str(empty)
        fen += '/'
    return fen[:-1]

def load_cv_fens():
    out = []
    def sort_key(x):
        m = re.search(r'p(\d+)', x)
        return int(m.group(1)) if m else 0
    for f in sorted(glob.glob(f"{CV_DIR}/p*.json"), key=sort_key):
        with open(f) as fh:
            d = json.load(fh)
        page = d.get("page")
        for cell_idx, board in enumerate(d.get("fens", [])):
            fen_pos = board_to_fen(board)
            fen = f"{fen_pos} w - - 0 1"
            out.append((page, cell_idx, board, fen))
    return out

def load_answers():
    with open(ANSWERS) as f:
        return json.load(f)

def brute_force_batch(fen_spns_list, answers_dict):
    """
    Given [(fen, idx), ...], try each FEN against each answer via chess.js.
    Returns {idx: [matched_spns]}
    Huge batch but only one Node launch.
    """
    node_script = f"""
const {{Chess}} = require('chess.js');
const answers = {json.dumps(answers_dict)};
const fens = {json.dumps(fen_spns_list)};
const out = {{}};
for (const [idx, fen] of fens) {{
  try {{ new Chess().load(fen); }}
  catch(e) {{ out[idx.toString()] = []; continue; }}
  const matches = [];
  for (const [spn, pgn] of Object.entries(answers)) {{
    const ch2 = new Chess();
    ch2.load(fen);
    let moves = pgn.replace(/\\{{[^}}]*\\}}/g,'').replace(/\\[.*?\\]/g,'').trim();
    moves = moves.replace(/1-0|0-1|½-½|\\*/g,'').trim();
    if (!moves) continue;
    const tokens = moves.split(/\\s+/).filter(Boolean)
      .map(t => t.replace(/^\\d+\\.+(?=[a-zA-Z])/, ''))
      .filter(t => !/^\\d+\\.+$/.test(t));
    let ok = true;
    for (const tok of tokens) {{
      try {{ ch2.move(tok); }}
      catch(e) {{ ok = false; break; }}
    }}
    if (ok) matches.push(parseInt(spn));
  }}
  out[idx.toString()] = matches;
}}
console.log(JSON.stringify(out));
"""
    try:
        r = subprocess.run(["node", "-e", node_script],
                           capture_output=True, text=True, timeout=600,
                           cwd="/home/harrison/projects/Chess")
        if r.returncode != 0:
            print(f"  Batch node err: {r.stderr[:200]}", file=sys.stderr)
            return {}
        return json.loads(r.stdout)
    except Exception as e:
        print(f"  Batch exception: {e}", file=sys.stderr)
        return {}

def main():
    entries = load_cv_fens()
    answers = load_answers()
    print(f"Loaded {len(entries)} FEN entries, {len(answers)} answers", file=sys.stderr)

    results = []

    # Validate FEN via chess.js
    print("Validating FENs...", file=sys.stderr)
    valid_fens = []
    for page, cell_idx, board, fen in entries:
        node_check = f"""
const {{Chess}} = require('chess.js');
try {{ new Chess().load({json.dumps(fen)}); console.log('OK'); }}
catch(e) {{ console.log('FAIL'); }}
"""
        r = subprocess.run(["node", "-e", node_check],
                           capture_output=True, text=True, timeout=5,
                           cwd="/home/harrison/projects/Chess")
        if r.stdout.strip() == 'OK':
            valid_fens.append((page, cell_idx, board, fen))
        else:
            results.append({
                "page": page, "cell_idx": cell_idx,
                "board": board, "fen": fen,
                "spn": None, "chapter": "invalid",
                "pgn": None, "valid": False,
                "reason": "bad_fen", "match_spns": []
            })

    print(f"  {len(valid_fens)} valid FENs, {len(results)} invalid FENs", file=sys.stderr)

    # Brute-force each valid FEN against all answers — batch all in one Node call
    print("Brute-forcing spn matches (single large Node call, this will take 2-5 min)...", file=sys.stderr)
    fen_indices = [(idx, fen) for idx, (_, _, _, fen) in enumerate(valid_fens)]
    match_results = brute_force_batch(fen_indices, answers)

    for idx, (page, cell_idx, board, fen) in enumerate(valid_fens):
        match_spns = match_results.get(str(idx), [])
        if match_spns:
            spn = min(match_spns)
            pgn = answers.get(str(spn), "")
            results.append({
                "page": page, "cell_idx": cell_idx,
                "board": board, "fen": fen,
                "spn": spn, "chapter": chapter_of(spn),
                "pgn": pgn, "valid": True,
                "match_spns": match_spns,
                "reason": f"matched {spn}"
            })
        else:
            results.append({
                "page": page, "cell_idx": cell_idx,
                "board": board, "fen": fen,
                "spn": None, "chapter": "unmatched",
                "pgn": None, "valid": False,
                "reason": "no_match", "match_spns": []
            })

    with open(OUT_CANDIDATES, "w") as f:
        json.dump(results, f, ensure_ascii=False, indent=2)

    valid = [r for r in results if r["valid"]]
    with open(OUT_VALIDATED, "w") as f:
        json.dump(valid, f, ensure_ascii=False, indent=2)

    print(f"\n=== Summary ===", file=sys.stderr)
    print(f"Total FENs: {len(entries)}", file=sys.stderr)
    print(f"Valid FENs: {len(valid_fens)}", file=sys.stderr)
    n_valid = sum(1 for r in results if r["valid"])
    n_no_match = sum(1 for r in results if not r["valid"] and r["reason"] == "no_match")
    n_bad_fen = sum(1 for r in results if not r["valid"] and r["reason"] == "bad_fen")
    print(f"Matched: {n_valid}", file=sys.stderr)
    print(f"No match: {n_no_match}", file=sys.stderr)
    print(f"Bad FEN: {n_bad_fen}", file=sys.stderr)

    by_chapter = {}
    for r in results:
        if r["valid"]:
            ch = r["chapter"]
            by_chapter[ch] = by_chapter.get(ch, 0) + 1
    print(f"\nPer chapter:", file=sys.stderr)
    for ch, n in sorted(by_chapter.items()):
        print(f"  {ch}: {n}", file=sys.stderr)

    return 0

if __name__ == "__main__":
    sys.exit(main())