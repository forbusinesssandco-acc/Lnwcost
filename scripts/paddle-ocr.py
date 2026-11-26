"""Read a receipt image with PaddleOCR's Thai model. Prints plain text to stdout."""
import sys

from paddleocr import PaddleOCR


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


def main() -> int:
    if len(sys.argv) < 2:
        print("missing image path", file=sys.stderr)
        return 2
    engine = PaddleOCR(
        lang="th",
        use_doc_orientation_classify=False,
        use_doc_unwarping=False,
        use_textline_orientation=False,
    )
    result = engine.predict(sys.argv[1])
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
    sys.stdout.buffer.write(("\n".join(lines)).encode("utf-8"))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
