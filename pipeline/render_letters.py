"""S2: render letters (.txt) into a PDF and a phone "photo" PNG.

The letter text goes into the HTML verbatim (white-space: pre-wrap), so the PDF text layer
is the same text and the evidence check in lib/ai/extract.ts still works on it.
The photo is a screenshot of the same page, then PIL: perspective, rotation, uneven light,
paper tint, sensor noise, blur and JPEG artifacts.

Usage (from truecost/):
    pip install -r pipeline/requirements.txt
    python pipeline/render_letters.py                     # the 3 hero letters in fixtures/letters
    python pipeline/render_letters.py path/to/a.txt ...   # any letters, output next to them

Browser: Playwright with installed Chrome, else Edge, else Playwright's own Chromium.
Without the playwright package it drives headless Chrome/Edge directly (--print-to-pdf,
--screenshot), same output. S9 reuses letter_html() / photo_effect() / Renderer.
"""
from __future__ import annotations

import html
import io
import os
import random
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter

try:
    from playwright.sync_api import sync_playwright
except ImportError:  # pip install playwright is optional
    sync_playwright = None

ROOT = Path(__file__).resolve().parent.parent
LETTERS = ROOT / "fixtures" / "letters"
HERO = ["whitmore", "lakeview", "lakeside"]

# Letter-size page at 96 dpi; the screenshot is taken at 1.5x.
PAGE_W, PAGE_H, SCALE = 816, 1056, 1.5
ACCENTS = {"whitmore": "#7a1f2b", "lakeview": "#1f4e79", "lakeside": "#2e6b3f"}

TEMPLATE = """<!doctype html>
<html><head><meta charset="utf-8"><style>
  @page {{ size: Letter; margin: 0.75in; }}
  html, body {{ margin: 0; background: #fff; color: #1b1b1b; }}
  @media screen {{ body {{ padding: 72px; }} }}
  .bar {{ height: 6px; background: {accent}; margin-bottom: 22px; }}
  pre {{ margin: 0; white-space: pre-wrap; font: 10.5pt/1.5 Consolas, "Courier New", monospace; }}
</style></head>
<body><div class="bar"></div><pre>{text}</pre></body></html>
"""


def letter_html(text: str, accent: str = "#444") -> str:
    """Letter text -> HTML. The text itself is not changed, only escaped."""
    return TEMPLATE.format(accent=accent, text=html.escape(text))


def _perspective_coeffs(src: list[tuple[float, float]], dst: list[tuple[float, float]]) -> list[float]:
    """Coefficients for Image.transform(PERSPECTIVE): maps output points `dst` to input points `src`."""
    rows: list[list[float]] = []
    rhs: list[float] = []
    for (x, y), (u, v) in zip(dst, src):
        rows.append([x, y, 1, 0, 0, 0, -u * x, -u * y])
        rows.append([0, 0, 0, x, y, 1, -v * x, -v * y])
        rhs += [u, v]
    # Gaussian elimination on the 8x8 system (no numpy needed).
    n = 8
    m = [r + [b] for r, b in zip(rows, rhs)]
    for c in range(n):
        p = max(range(c, n), key=lambda r: abs(m[r][c]))
        m[c], m[p] = m[p], m[c]
        for r in range(n):
            if r != c:
                f = m[r][c] / m[c][c]
                m[r] = [a - f * b for a, b in zip(m[r], m[c])]
    return [m[i][n] / m[i][i] for i in range(n)]


def photo_effect(page_png: bytes, seed: str) -> Image.Image:
    """A clean page screenshot -> something that looks like a phone photo of a printed letter."""
    rnd = random.Random(seed)
    page = Image.open(io.BytesIO(page_png)).convert("RGB")
    w, h = page.size

    # Paper is never pure white: warm tint and slightly lower contrast.
    page = ImageChops.multiply(page, Image.new("RGB", page.size, (247, 243, 233)))
    page = ImageEnhance.Contrast(page).enhance(0.92)

    # Uneven light: a broad gradient from one corner plus a soft shadow at the bottom edge.
    light = Image.new("L", (2, 2))
    light.putdata([255, 236, 228, 200] if rnd.random() < 0.5 else [236, 255, 200, 228])
    light = light.resize(page.size, Image.Resampling.BILINEAR)
    page = ImageChops.multiply(page, Image.merge("RGB", [light] * 3))

    # Desk background, then the sheet slightly tilted in perspective.
    margin = int(w * 0.07)
    cw, ch = w + 2 * margin, h + 2 * margin
    desk = Image.new("RGB", (cw, ch), (96, 84, 72))
    desk = Image.blend(desk, Image.effect_noise((cw, ch), 40).convert("RGB"), 0.12)
    j = lambda k: rnd.uniform(-k, k)  # noqa: E731
    dst = [
        (margin + j(18), margin + j(14)),
        (margin + w + j(18), margin + j(22)),
        (margin + w + j(26), margin + h + j(14)),
        (margin + j(26), margin + h + j(22)),
    ]
    coeffs = _perspective_coeffs([(0, 0), (w, 0), (w, h), (0, h)], dst)
    warped = page.transform((cw, ch), Image.Transform.PERSPECTIVE, coeffs, Image.Resampling.BICUBIC)
    mask = Image.new("L", (cw, ch), 0)
    ImageDraw.Draw(mask).polygon(dst, fill=255)
    shadow = Image.new("L", (cw, ch), 0)
    ImageDraw.Draw(shadow).polygon([(x + 10, y + 14) for x, y in dst], fill=120)
    shadow = shadow.filter(ImageFilter.GaussianBlur(18))
    desk = Image.composite(Image.new("RGB", (cw, ch), (40, 34, 28)), desk, shadow)
    img = Image.composite(warped, desk, mask)

    img = img.rotate(j(2.2), resample=Image.Resampling.BICUBIC, fillcolor=(96, 84, 72))

    # Sensor noise, a little defocus, then the JPEG the phone would have written.
    img = Image.blend(img, Image.effect_noise(img.size, 60).convert("RGB"), 0.05)
    img = img.filter(ImageFilter.GaussianBlur(0.7))
    img.thumbnail((1400, 1400), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=70)
    return Image.open(io.BytesIO(buf.getvalue())).convert("RGB")


CHROME_PATHS = [
    os.environ.get("CHROME_PATH", ""),
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    shutil.which("google-chrome") or "",
    shutil.which("chromium") or "",
]


class Renderer:
    """HTML -> (PDF bytes, PNG screenshot bytes) with Playwright, or headless Chrome as a fallback."""

    def __enter__(self) -> "Renderer":
        self._pw = self._browser = None
        if sync_playwright:
            self._pw = sync_playwright().start()
            for channel in ("chrome", "msedge", None):
                try:
                    self._browser = self._pw.chromium.launch(channel=channel) if channel else self._pw.chromium.launch()
                    break
                except Exception:  # noqa: BLE001 - try the next browser
                    continue
        if not self._browser:
            self._chrome = next((p for p in CHROME_PATHS if p and Path(p).exists()), None)
            if not self._chrome:
                raise RuntimeError("No browser: pip install playwright, or set CHROME_PATH to Chrome/Edge.")
        return self

    def __exit__(self, *exc: object) -> None:
        if self._browser:
            self._browser.close()
        if self._pw:
            self._pw.stop()

    def render(self, doc: str) -> tuple[bytes, bytes]:
        if self._browser:
            page = self._browser.new_page(viewport={"width": PAGE_W, "height": PAGE_H}, device_scale_factor=SCALE)
            page.set_content(doc, wait_until="load")
            pdf = page.pdf(format="Letter", print_background=True)
            shot = page.screenshot(full_page=True)
            page.close()
            return pdf, shot
        with tempfile.TemporaryDirectory() as tmp:
            src, pdf, png = Path(tmp, "letter.html"), Path(tmp, "letter.pdf"), Path(tmp, "letter.png")
            src.write_text(doc, encoding="utf-8")
            base = [self._chrome, "--headless=new", "--disable-gpu", "--hide-scrollbars", f"--user-data-dir={tmp}/profile"]
            url = src.resolve().as_uri()
            subprocess.run([*base, "--no-pdf-header-footer", f"--print-to-pdf={pdf}", url], check=True, capture_output=True, timeout=60)
            subprocess.run(
                [*base, f"--window-size={PAGE_W},{PAGE_H}", f"--force-device-scale-factor={SCALE}", f"--screenshot={png}", url],
                check=True, capture_output=True, timeout=60,
            )
            return pdf.read_bytes(), png.read_bytes()


def render(renderer: Renderer, txt: Path, out_dir: Path | None = None) -> tuple[Path, Path]:
    """<name>.txt -> <name>.pdf (text layer = letter text) and <name>.png (phone photo)."""
    out_dir = out_dir or txt.parent
    name = txt.stem
    doc = letter_html(txt.read_text(encoding="utf-8"), ACCENTS.get(name, "#444"))
    pdf_bytes, shot = renderer.render(doc)
    pdf = out_dir / f"{name}.pdf"
    pdf.write_bytes(pdf_bytes)
    png = out_dir / f"{name}.png"
    photo_effect(shot, seed=name).save(png, optimize=True)
    return pdf, png


def main() -> None:
    files = [Path(a) for a in sys.argv[1:]] or [LETTERS / f"{n}.txt" for n in HERO]
    with Renderer() as r:
        print("browser:", "playwright" if r._browser else r._chrome)
        for txt in files:
            pdf, png = render(r, txt)
            print(f"{txt.name}: {pdf.name} {pdf.stat().st_size // 1024} KB, {png.name} {png.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
