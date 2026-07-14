#!/usr/bin/env python3
"""
Driver: Run Chessvision on lower book pages and dump FEN candidates.

Outputs:
  extracted/cv_batch_p{start}_p{end}.json — list of {page, fen_raw, fen_normalized, spn}

Usage:
  python3 run_chessvision_batch.py <start_page> <end_page>

Ch.8 spans book pages 6-20 (PDF pages 7-21 with cover offset).
Ch.9 spans book pages 22-37 (PDF pages 23-38).
"""

import sys
import os
import subprocess
import json

CD = "/home/harrison/projects/Chess"
PDF = os.path.join(CD, "pdf/11897265.pdf")
CV_DIR = "/tmp/chess_diagram_to_fen"
PYTHON = "/tmp/chesspdf_venv/bin/python"

# Book page → starting puzzle number (from prior reading)
BOOK_PAGE_TO_SPN = {
    # Ch.8 starts at book pg 6 = spn 401
    # 4 puzzles per page
}

def run_chessvision(page):
    """Run chess_diagram_to_fen on a single PDF page. Returns list of raw FEN strings (rank1-rank8 with dashes)."""
    script = f'''
import sys, json
sys.path.insert(0, "{CV_DIR}")
import os
os.chdir("{CV_DIR}")
from pdf2image import convert_from_path
import cv2
from utils.chess_diagram_detector import board_detection
from utils.diagram2FEN import predict_fen

imgs = convert_from_path("{PDF}", first_page={page}, last_page={page + 1}, dpi=500)
if not imgs:
    print(json.dumps({{"fens": [], "rois": 0}}))
    sys.exit(0)
img_path = "/tmp/chessvision_run/page_{page:03d}.jpg"
imgs[0].save(img_path, "JPEG")
image = cv2.imread(img_path)
rois, _ = board_detection(image)
fens = []
for roi in rois:
    try:
        fens.append(predict_fen(roi))
    except Exception:
        fens.append("ERROR")
print(json.dumps({{"fens": fens, "rois": len(rois)}}))
'''
    r = subprocess.run([PYTHON, "-c", script], capture_output=True, text=True, timeout=180)
    if r.returncode != 0:
        return None, r.stderr[-300:]
    try:
        data = json.loads(r.stdout.strip())
        return data.get("fens", []), None
    except Exception:
        return None, r.stdout[:300]

def normalize(fen_raw):
    """Convert CV format 'rank-rank-...' → standard FEN."""
    return fen_raw.replace("-", "/") + " w - - 0 1"

def main():
    if len(sys.argv) < 3:
        print("Usage: python3 run_chessvision_batch.py <start_page> <end_page>")
        sys.exit(1)
    start = int(sys.argv[1])
    end = int(sys.argv[2])

    os.makedirs("/tmp/chessvision_run", exist_ok=True)
    all_pages = {}
    for page in range(start, end + 1):
        fens, err = run_chessvision(page)
        if err:
            print(f"  Page {page}: ERROR {err}")
            continue
        fens = fens or []
        book_page = page  # PDF page = book page after offset
        if book_page < 6:
            continue
        base_spn = 401 + (book_page - 6) * 4
        entries = []
        for i, fen_raw in enumerate(fens):
            spn = base_spn + i
            entries.append({
                "page": book_page,
                "cell": i + 1,
                "spn": spn,
                "fen_raw": fen_raw,
                "fen": normalize(fen_raw) if fen_raw and fen_raw != "ERROR" else None,
            })
        all_pages[book_page] = entries
        print(f"  Page {book_page}: {len(fens)} boards, spn {base_spn}-{base_spn + len(fens) - 1}")

    out_path = os.path.join(CD, f"extracted/cv_batch_p{start}_p{end}.json")
    with open(out_path, "w") as f:
        json.dump(all_pages, f, ensure_ascii=False, indent=2)
    print(f"\nSaved {len(all_pages)} pages to {out_path}")

if __name__ == "__main__":
    main()