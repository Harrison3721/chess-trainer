"""
Wrapper around chess_diagram_to_fen: 修复 first_page/last_page 默认值和范围 bug。
把 PDF → 棋盘检测 → FEN 输出，存成 JSON，附带 source 页码。
"""
import os
import sys
import json
import tempfile
import argparse
import warnings
warnings.filterwarnings('ignore')

import cv2
import pandas as pd

sys.path.insert(0, '/tmp/chess_diagram_to_fen')
from utils.chess_diagram_detector import board_detection
from utils.diagram2FEN import predict_fen
from utils.pdf_to_images import save_pdf_images
from utils.diagram2FEN import generate_lichess_link


def process_pdf(pdf_path, start_page=None, last_page=None, source_label=None):
    """Process a PDF and return list of {diagram_number, fen, lichess_link, page_in_pdf, cell_index}."""
    results = []
    diagram_no = 1

    if start_page is None:
        start_page = 1
    if last_page is None:
        last_page = 9999

    with tempfile.TemporaryDirectory() as temp_dir:
        # Patch save_pdf_images: ensure we cover start_page..last_page inclusive
        from pdf2image import convert_from_path
        for page in range(start_page, last_page + 1, 15):
            end = min(page + 14, last_page)
            batch = convert_from_path(pdf_path, first_page=page, last_page=end, dpi=400)
            for idx, im in enumerate(batch):
                img_path = os.path.join(temp_dir, f'p{page + idx}.jpg')
                im.save(img_path, 'JPEG')

        page_files = sorted(os.listdir(temp_dir), key=lambda x: int(x[1:].split('.')[0]))
        for filename in page_files:
            if not filename.endswith('.jpg'):
                continue
            image_path = os.path.join(temp_dir, filename)
            page_in_pdf = int(filename[1:].split('.')[0])

            image = cv2.imread(image_path)
            if image is None:
                continue

            rois, _ = board_detection(image)
            for cell_idx, roi in enumerate(rois):
                fen = predict_fen(roi)
                if not fen or fen.strip() in ('', '-'):
                    continue
                lichess = generate_lichess_link(fen)
                results.append({
                    'diagram_number': diagram_no,
                    'fen': fen,
                    'lichess_link': lichess,
                    'page_in_pdf': page_in_pdf,
                    'cell_index': cell_idx + 1,  # 1..N from top-left to bottom-right
                })
                diagram_no += 1

    return results


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('pdf_path')
    parser.add_argument('--start', type=int, default=1)
    parser.add_argument('--last', type=int, default=9999)
    parser.add_argument('--label', required=True, help="source label like '上册'")
    parser.add_argument('--out', required=True, help="output JSON path")
    args = parser.parse_args()

    results = process_pdf(args.pdf_path, args.start, args.last, args.label)
    for r in results:
        r['source_book'] = args.label
    with open(args.out, 'w', encoding='utf-8') as f:
        json.dump(results, f, ensure_ascii=False, indent=2)
    print(f"Wrote {len(results)} FENs to {args.out}")
    print("Sample first 3:")
    for r in results[:3]:
        print(f"  p{r['page_in_pdf']:>3} cell{r['cell_index']}  {r['fen']}")


if __name__ == '__main__':
    main()