#!/usr/bin/env python3
"""
Batch vision-driven lower book extraction driver.

For each page in Ch.8 range:
1. Run Chessvision (patrick25076/chess_diagram_to_fen) on the PDF page → get 4 FEN candidates
2. Vision-read the answer page for PGN
3. Combine into candidate JSON
4. Run audit_vision.py to validate
5. For invalid puzzles, re-vision the page (this script does only the first pass)

Usage:
  python3 extract_lower_pages.py <start_page> <end_page>
"""

import sys
import os
import subprocess
import json
import shutil

CD = "/home/harrison/projects/Chess"
PDF = os.path.join(CD, "pdf/11897265.pdf")
IMG_DIR = os.path.join(CD, "extracted/images")
CV_DIR = "/tmp/chess_diagram_to_fen"
PYTHON = "/tmp/chesspdf_venv/bin/python"

def run_chessvision_on_page(page):
    """Run chess_diagram_to_fen on PDF page and return FEN list (raw format with dashes)."""
    os.makedirs("/tmp/chessvision_run", exist_ok=True)
    script = f"""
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
    print(json.dumps({{"fens": []}}))
    sys.exit(0)

img_path = "/tmp/chessvision_run/page_{page:03d}.jpg"
imgs[0].save(img_path, "JPEG")
image = cv2.imread(img_path)
rois, _ = board_detection(image)
fens = []
for roi in rois:
    try:
        fen = predict_fen(roi)
        fens.append(fen)
    except Exception as e:
        fens.append("ERROR")
print(json.dumps({{"fens": fens}}))
"""
    r = subprocess.run([PYTHON, "-c", script], capture_output=True, text=True, timeout=120)
    try:
        return json.loads(r.stdout.strip())["fens"]
    except Exception:
        print(f"  CV error for page {page}: {r.stderr[:200]}", file=sys.stderr)
        return []

def normalize_cv_fen(cv_fen):
    """Convert 'rank-rank-...' to standard FEN (assumes default w turn)."""
    return cv_fen.replace("-", "/") + " w - - 0 1"

def load_answer_page(page_in_book):
    """Look up answer page from extracted images. Book pg → pdf pg mapping."""
    # Approximate: pdf page = book page (no offset because no separate cover)
    # Look at p65-XXX.png where XXX = book pg
    img_path = os.path.join(IMG_DIR, f"p65-{page_in_book:03d}.png")
    if not os.path.exists(img_path):
        return None
    return img_path

def main():
    if len(sys.argv) < 3:
        print("Usage: python3 extract_lower_pages.py <start_page> <end_page>")
        sys.exit(1)
    start = int(sys.argv[1])
    end = int(sys.argv[2])

    all_results = {}
    for page in range(start, end + 1):
        print(f"\n=== PDF page {page} (book page {page}) ===")
        cv_fens = run_chessvision_on_page(page)
        print(f"  CV: {len(cv_fens)} boards detected")
        all_results[page] = {"cv_fens_raw": cv_fens, "cv_fens_normalized": [normalize_cv_fen(f) for f in cv_fens]}

    out_path = os.path.join(CD, "extracted/cv_batch_pages.json")
    with open(out_path, "w") as f:
        json.dump(all_results, f, ensure_ascii=False, indent=2)
    print(f"\nSaved {len(all_results)} pages to {out_path}")

if __name__ == "__main__":
    main()