#!/usr/bin/env python3
"""
Lower book FEN/PGN extractor — vision-driven loop.

Flow:
1. Read pre-recorded candidate JSON (vision output)
2. chess.js validate each puzzle's main line
3. If valid: mark valid; if invalid: print reason, suggest re-reading page
4. Also checks: first move is legal, main line walks to terminal symbol
"""

import json
import sys
import os
import subprocess
import time

CD = "/home/harrison/projects/Chess"
VALIDATOR = os.path.join(CD, "scripts", "validate_lower_book.mjs")

def run_node_script(script_rel, *args):
    """Run a node script and return (stdout, stderr, returncode)."""
    cmd = ["node", script_rel] + list(args)
    r = subprocess.run(cmd, cwd=CD, capture_output=True, text=True)
    return r.stdout, r.stderr, r.returncode

def verify_fen_legal(fen):
    """Quick FEN validity check via node."""
    out, err, rc = run_node_script(
        "-e",
        f'const {{validateFen}} = require("chess.js"); const r = validateFen({json.dumps(fen)}); console.log(JSON.stringify(r));'
    )
    try:
        return json.loads(out.strip())
    except Exception:
        return {"ok": False, "error": err}

def replay_main_line(fen, main_line_moves):
    """Walk a chess board with given SAN moves. Returns list of failures."""
    moves_json = json.dumps(main_line_moves)
    fen_json = json.dumps(fen)
    out, err, rc = run_node_script(
        "-e",
        f'''const {{Chess}} = require("chess.js");
const c = new Chess({fen_json});
const moves = {moves_json};
const out = [];
for (const m of moves) {{
  try {{
    const r = c.move(m);
    out.push({{san: m, ok: !!r, turn: c.turn(), fen: c.fen()}});
  }} catch(e) {{
    out.push({{san: m, ok: false, error: String(e.message || e), turn: c.turn()}});
    break;
  }}
}}
console.log(JSON.stringify(out));
'''
    )
    try:
        return json.loads(out.strip())
    except Exception:
        return [{"error": err or "parse fail"}]

def try_first_move(fen, san):
    """Check if a SAN move is legal from FEN. Returns verbose info."""
    fen_json = json.dumps(fen)
    san_json = json.dumps(san)
    out, err, rc = run_node_script(
        "-e",
        f'''const {{Chess}} = require("chess.js");
const c = new Chess({fen_json});
const moves = c.moves({{verbose: true}});
const target = {san_json};
// Check if `target` matches any legal move (compare san)
const matched = moves.find(m => m.san === target || m.san.replace(/[+#]+$/, "") === target.replace(/[+#]+$/, ""));
if (matched) {{
  console.log(JSON.stringify({{legal: true, san: matched.san, from: matched.from, to: matched.to, piece: matched.piece, color: matched.color}}));
}} else {{
  // Find closest partial matches
  const base = target.replace(/[+#]+$/, "").replace(/[RNBQK]/, "");
  const partial = moves.filter(m => m.san.startsWith(base) || base.startsWith(m.san.replace(/[+#]+$/,"")));
  console.log(JSON.stringify({{legal: false, attempted: target, partial: partial.map(m=>m.san).slice(0,5), all_moves: moves.map(m=>m.san).slice(0,20)}}));
}}
'''
    )
    try:
        return json.loads(out.strip())
    except Exception:
        return {"legal": False, "error": err}

def strip_variations(pgn):
    """Remove [variation] and {comment} blocks from PGN."""
    import re
    s = re.sub(r"\[[^\]]*\]", " ", pgn)
    s = re.sub(r"\{[^}]*\}", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s

def extract_main_moves(pgn):
    """Extract the main line SAN moves (skip move numbers like '1.', result tokens, annotation marks)."""
    cleaned = strip_variations(pgn)
    tokens = cleaned.split(" ")
    moves = []
    for tok in tokens:
        if tok in ("1-0", "0-1", "1/2-1/2", "½-½", "*"):
            continue
        # strip move number prefix like "1." or "12..." (handles trailing dots too)
        import re
        san = re.sub(r"^\d+\.+", "", tok).strip()
        # strip chess annotation marks: !!, !, ?, ??, ?!, !?
        san = re.sub(r"[!?]+$", "", san).strip()
        if san:
            moves.append(san)
    return moves

def audit_puzzle(puzzle):
    """Full audit: FEN + main line + first move + terminal."""
    fen = puzzle["fen"]
    full_sol = puzzle["full_solution"]
    moves = extract_main_moves(full_sol)
    side = puzzle.get("side_to_move", "w")
    goal = puzzle.get("goal", "")

    result = {
        "spn": puzzle["source_puzzle_number"],
        "fen": fen,
        "side": side,
        "goal": goal,
        "main_moves_count": len(moves),
        "first_move": moves[0] if moves else None,
        "errors": [],
    }

    # 1. FEN validity
    fen_check = verify_fen_legal(fen)
    if not fen_check.get("ok"):
        result["errors"].append({"type": "invalid_fen", "msg": fen_check.get("error")})
        return result

    # 2. First move legality
    if moves:
        first_check = try_first_move(fen, moves[0])
        result["first_move_legal"] = first_check.get("legal", False)
        if not first_check.get("legal"):
            result["errors"].append({
                "type": "first_move_illegal",
                "msg": f"Move {moves[0]} not legal from FEN",
                "all_legal_first_moves": first_check.get("all_moves", []),
                "partial_matches": first_check.get("partial", []),
            })
            return result

    # 3. Full main line walk
    walk = replay_main_line(fen, moves)
    for step in walk:
        if not step.get("ok"):
            result["errors"].append({
                "type": "main_line_break",
                "msg": f"Failed at move {step.get('san')}: {step.get('error')}",
                "walked": walk[:walk.index(step)+1],
            })
            return result

    # 4. Terminal check
    last_fen = walk[-1].get("fen") if walk else fen
    # Check terminal
    out, err, rc = run_node_script(
        "-e",
        f'''const {{Chess}} = require("chess.js");
const c = new Chess({json.dumps(last_fen)});
const r = {{ checkmate: c.isCheckmate(), stalemate: c.isStalemate(), draw: c.isDraw(), insufficient: c.isInsufficientMaterial(), fen: c.fen()}};
const b = c.board(); let w=0,bb=0;
const vals = {{p:1,n:3,b:3,r:5,q:9}};
b.flat().forEach(sq => {{ if (sq) {{ const v = vals[sq.type]||0; if (sq.color==="w") w+=v; else bb+=v; }} }});
r.material = w - bb;
r.turn = c.turn();
console.log(JSON.stringify(r));
'''
    )
    try:
        term = json.loads(out.strip())
    except Exception:
        term = {"error": err}
    result["terminal"] = term

    # 5. Check goal matches terminal
    if goal == "#":
        result["goal_match"] = term.get("checkmate", False)
    elif goal == "+-":
        if side == "w":
            result["goal_match"] = term.get("checkmate", False) or term.get("material", 0) > 3
        else:
            result["goal_match"] = term.get("checkmate", False)  # 1-0 declared means white wins
    elif goal == "-+":
        if side == "b":
            result["goal_match"] = term.get("checkmate", False) or term.get("material", 0) < -3
        else:
            result["goal_match"] = term.get("checkmate", False)
    elif goal == "=":
        result["goal_match"] = term.get("stalemate", False) or term.get("draw", False) or abs(term.get("material", 0)) <= 3

    result["status"] = "valid" if not result["errors"] else "invalid"
    return result

def main():
    if len(sys.argv) < 2:
        print("Usage: python3 audit_vision.py <candidate.json>")
        sys.exit(1)
    inp = sys.argv[1]
    if not os.path.isabs(inp):
        inp = os.path.join(CD, inp)
    with open(inp) as f:
        puzzles = json.load(f)

    print(f"Auditing {len(puzzles)} puzzles from {inp}\n")
    valid_count = 0
    invalid = []
    for p in puzzles:
        a = audit_puzzle(p)
        a.setdefault("status", "valid" if not a.get("errors") else "invalid")
        status = "✓" if a["status"] == "valid" else "✗"
        print(f"  {status} {a['spn']}: {a['first_move']} | fen={a['fen'][:40]}... | goal={a['goal']}")
        if a["status"] == "valid":
            valid_count += 1
            print(f"      terminal: {a.get('terminal')}")
            print(f"      goal_match: {a.get('goal_match')}")
        else:
            invalid.append(a)
            for e in a["errors"]:
                print(f"      ERROR: {e.get('type')}: {e.get('msg')}")
                if "all_legal_first_moves" in e:
                    print(f"        legal first moves: {e['all_legal_first_moves']}")
                if "partial_matches" in e and e["partial_matches"]:
                    print(f"        partial matches: {e['partial_matches']}")

    print(f"\nSummary: {valid_count}/{len(puzzles)} valid, {len(invalid)} invalid")
    if invalid:
        print("\n=== Invalid puzzles need re-reading ===")
        for a in invalid:
            print(f"\n  SPN {a['spn']} ({a['goal']}):")
            print(f"    current fen: {a['fen']}")
            print(f"    expected first move: {a['first_move']}")
            for e in a["errors"]:
                if e.get("type") == "first_move_illegal":
                    print(f"    legal alternatives: {e.get('all_legal_first_moves', [])[:8]}")
                elif e.get("type") == "main_line_break":
                    print(f"    main line break: {e.get('msg')}")
                elif e.get("type") == "invalid_fen":
                    print(f"    FEN error: {e.get('msg')}")

if __name__ == "__main__":
    main()