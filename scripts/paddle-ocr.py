"""Read a receipt image with PaddleOCR's Thai model.

Used by POST /api/ocr/paddle and PDF scan fallback (convertWithPaddlePdf → pdfFirstPagePng).
Output feeds parseProcurementMarkdown / parseVisionBlockQuotation — see docs/OCR.md.

One image path: print plain text.
`--serve`: load the model once, then read one path per stdin line and print one JSON line.

Detection runs with the long side capped at 1280px. Recognition still crops the
original image, so line text stays the same while the server detector does less work.
"""
import json
import os
import sys

_THREADS = str(min(os.cpu_count() or 4, 8))
os.environ["OMP_NUM_THREADS"] = _THREADS
os.environ["MKL_NUM_THREADS"] = _THREADS
os.environ["KMP_BLOCKTIME"] = "0"
os.environ.setdefault("FLAGS_use_mkldnn", "1")

import cv2
from paddleocr import PaddleOCR

cv2.setNumThreads(1)


def line_text(item) -> str:
    if isinstance(item, str):
        return item.strip()
    if isinstance(item, dict):
        for key in ("rec_text", "text", "transcription"):
            value = item.get(key)
            if isinstance(value, str) and value.strip():
                return value.strip()
    if isinstance(item, (list, tuple)):
        for part in item:
            found = line_text(part)
            if found:
                return found
    return ""


def engine() -> PaddleOCR:
    return PaddleOCR(
        lang="th",
        device="cpu",
        enable_mkldnn=True,
        mkldnn_cache_capacity=100,
        cpu_threads=int(_THREADS),
        use_doc_orientation_classify=False,
        use_doc_unwarping=False,
        use_textline_orientation=False,
        text_det_limit_side_len=1280,
        text_det_limit_type="max",
        text_recognition_batch_size=8,
    )


def read_image(ocr: PaddleOCR, image_path: str) -> str:
    result = ocr.predict(image_path)
    lines: list[str] = []
    pages = result if isinstance(result, list) else [result]
    for page in pages:
        payload = page
        if hasattr(page, "json"):
            payload = page.json
        elif hasattr(page, "res"):
            payload = page.res
        if isinstance(payload, dict) and isinstance(payload.get("res"), dict):
            payload = payload["res"]
        if isinstance(payload, dict):
            texts = payload.get("rec_texts") or payload.get("rec_text")
            if isinstance(texts, list):
                lines.extend(text.strip() for text in texts if isinstance(text, str) and text.strip())
                continue
            if isinstance(texts, str) and texts.strip():
                lines.append(texts.strip())
                continue
        found = line_text(payload)
        if found:
            lines.append(found)
    return "\n".join(lines)


def serve() -> int:
    ocr = engine()
    sys.stdout.buffer.write(b'{"ready":true}\n')
    sys.stdout.buffer.flush()
    for raw in sys.stdin:
        image_path = raw.strip()
        if not image_path:
            continue
        try:
            payload = {"ok": True, "text": read_image(ocr, image_path)}
        except Exception as error:
            payload = {"ok": False, "error": str(error)[:500]}
        sys.stdout.buffer.write((json.dumps(payload, ensure_ascii=False) + "\n").encode("utf-8"))
        sys.stdout.buffer.flush()
    return 0


def main() -> int:
    if len(sys.argv) >= 2 and sys.argv[1] == "--serve":
        return serve()
    if len(sys.argv) < 2:
        print("missing image path", file=sys.stderr)
        return 2
    sys.stdout.buffer.write(read_image(engine(), sys.argv[1]).encode("utf-8"))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
