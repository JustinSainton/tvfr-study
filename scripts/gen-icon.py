"""
Generate the app icon + splash. Pure-PIL procedural generation so we don't ship
binary sources. Aesthetic: warm dark base, gold pulse-line accent through a
stylized 'P'. Matches the field-manual design direction.

Outputs:
  assets/icon.png            (1024x1024 — App Store icon)
  assets/adaptive-icon.png   (1024x1024 — Android foreground)
  assets/splash-icon.png     (1024x1024 — splash)
  assets/favicon.png         (48x48 — web favicon)
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets"

BG      = (23, 25, 29)      # #17191d
BG_EDGE = (15, 16, 19)
GOLD    = (214, 184, 112)   # #d6b870
GOLD_DIM= (86, 72, 41)
CREAM   = (244, 242, 236)

SIZE = 1024


def find_font(size: int) -> ImageFont.ImageFont:
    # Try a few common bold fonts; fall back to PIL default.
    candidates = [
        "/System/Library/Fonts/HelveticaNeue.ttc",
        "/System/Library/Fonts/Helvetica.ttc",
        "/System/Library/Fonts/Supplemental/Futura.ttc",
        "/System/Library/Fonts/SFNSDisplay.ttf",
    ]
    for path in candidates:
        if Path(path).exists():
            try:
                return ImageFont.truetype(path, size)
            except OSError:
                continue
    return ImageFont.load_default()


def radial_bg(size: int) -> Image.Image:
    img = Image.new("RGB", (size, size), BG)
    px = img.load()
    cx = cy = size / 2
    for y in range(size):
        for x in range(size):
            dx = (x - cx) / cx
            dy = (y - cy) / cy
            d = min(1.0, (dx * dx + dy * dy) ** 0.5)
            # darken radially toward edges
            t = d * d
            r = int(BG[0] * (1 - t) + BG_EDGE[0] * t)
            g = int(BG[1] * (1 - t) + BG_EDGE[1] * t)
            b = int(BG[2] * (1 - t) + BG_EDGE[2] * t)
            px[x, y] = (r, g, b)
    return img


def pulse_path(draw: ImageDraw.ImageDraw, size: int):
    # A stylized ECG pulse line across middle, tinted gold, subtle.
    cy = size * 0.66
    amp = size * 0.07
    segments = [
        (size * 0.10, cy),
        (size * 0.22, cy),
        (size * 0.30, cy - amp * 0.2),
        (size * 0.36, cy + amp * 1.8),
        (size * 0.42, cy - amp * 2.4),
        (size * 0.50, cy),
        (size * 0.58, cy),
        (size * 0.66, cy - amp * 0.2),
        (size * 0.72, cy + amp * 0.5),
        (size * 0.80, cy),
        (size * 0.90, cy),
    ]
    draw.line(segments, fill=GOLD_DIM, width=int(size * 0.015), joint="curve")


def compose_icon(size: int = SIZE) -> Image.Image:
    base = radial_bg(size)
    draw = ImageDraw.Draw(base, "RGBA")

    # Faint border hairline for "manual cover" feel
    margin = int(size * 0.04)
    draw.rounded_rectangle(
        (margin, margin, size - margin, size - margin),
        radius=int(size * 0.04),
        outline=(255, 255, 255, 16),
        width=2,
    )

    pulse_path(draw, size)

    # Foreground glyph: large condensed 'P' in gold
    glyph_size = int(size * 0.72)
    font = find_font(glyph_size)
    text = "P"
    bbox = draw.textbbox((0, 0), text, font=font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    tx = (size - tw) / 2 - bbox[0]
    ty = (size - th) / 2 - bbox[1] - size * 0.03
    # subtle shadow
    shadow = Image.new("RGBA", base.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.text((tx + size * 0.01, ty + size * 0.015), text, font=font, fill=(0, 0, 0, 160))
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=size * 0.01))
    base = Image.alpha_composite(base.convert("RGBA"), shadow)

    draw = ImageDraw.Draw(base, "RGBA")
    draw.text((tx, ty), text, font=font, fill=GOLD)

    # small "EMS" tag under glyph
    label_font = find_font(int(size * 0.06))
    label = "EMS PROTOCOLS"
    lbbox = draw.textbbox((0, 0), label, font=label_font)
    lw = lbbox[2] - lbbox[0]
    draw.text(
        ((size - lw) / 2 - lbbox[0], size * 0.82 - lbbox[1]),
        label,
        font=label_font,
        fill=(CREAM[0], CREAM[1], CREAM[2], 120),
    )

    return base.convert("RGB")


def compose_splash(size: int = SIZE) -> Image.Image:
    # Splash: same bg, small centered wordmark only. Apps look better with
    # minimal splash — less flashbang, more "field manual opening."
    base = radial_bg(size)
    draw = ImageDraw.Draw(base, "RGBA")

    glyph_size = int(size * 0.30)
    font = find_font(glyph_size)
    text = "Prep"
    bbox = draw.textbbox((0, 0), text, font=font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    tx = (size - tw) / 2 - bbox[0]
    ty = (size - th) / 2 - bbox[1]
    draw.text((tx, ty), text, font=font, fill=GOLD)

    label_font = find_font(int(size * 0.035))
    label = "Washington County EMS"
    lbbox = draw.textbbox((0, 0), label, font=label_font)
    lw = lbbox[2] - lbbox[0]
    draw.text(
        ((size - lw) / 2 - lbbox[0], ty + th + size * 0.04 - lbbox[1]),
        label,
        font=label_font,
        fill=(CREAM[0], CREAM[1], CREAM[2], 140),
    )

    return base.convert("RGB")


def main():
    icon = compose_icon(SIZE)
    icon.save(OUT / "icon.png", "PNG")
    icon.save(OUT / "adaptive-icon.png", "PNG")

    splash = compose_splash(SIZE)
    splash.save(OUT / "splash-icon.png", "PNG")

    favicon = icon.resize((48, 48), Image.LANCZOS)
    favicon.save(OUT / "favicon.png", "PNG")

    print("Wrote:")
    for f in ("icon.png", "adaptive-icon.png", "splash-icon.png", "favicon.png"):
        p = OUT / f
        print(f"  {p}  {p.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
