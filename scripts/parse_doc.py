"""Best-effort Chinese text extraction from a .doc file (WPS-style).

Strategy:
1. Read WordDocument as bytes.
2. Decode the whole thing as UTF-16-LE and keep only printable/CJK chars.
3. Optionally look for "FAS" (field-and-stream) structure and special-text ranges.
"""
import struct
import sys
import olefile


def extract_chinese_text(doc_path: str) -> str:
    ole = olefile.OleFileIO(doc_path)
    if not ole.exists('WordDocument'):
        return ''

    wd = ole.openstream('WordDocument').read()
    # Decode as UTF-16-LE and keep meaningful chars
    raw = wd.decode('utf-16-le', errors='replace')
    keep = []
    for c in raw:
        if c.isprintable() or '\u4e00' <= c <= '\u9fff' or c in '\n\r\t ':
            keep.append(c)
    text = ''.join(keep)
    # Squash runs of whitespace
    import re
    text = re.sub(r'[ \t]+', ' ', text)
    text = re.sub(r'\n{2,}', '\n', text)
    return text.strip()


if __name__ == '__main__':
    print(extract_chinese_text(sys.argv[1]))