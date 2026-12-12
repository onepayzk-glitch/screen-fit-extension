"""Generate crisp rounded-square ScreenFit icons for Chrome and Safari."""

from pathlib import Path
from PIL import Image, ImageDraw


SIZES = [16, 32, 48, 128, 256, 512]
OUT_DIR = Path(__file__).resolve().parent.parent / "extension" / "icons"


def draw_icon(size: int) -> Image.Image:
    scale = 4
    canvas_size = size * scale
    img = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    pad = int(canvas_size * 0.06)
    radius = int(canvas_size * 0.22)

    # Gradient-like layered background (deep indigo to teal-blue)
    for y in range(pad, canvas_size - pad):
        t = (y - pad) / max(1, (canvas_size - 2 * pad))
        r = int(28 + (16 - 28) * t)
        g = int(78 + (152 - 78) * t)
        b = int(216 + (198 - 216) * t)
        draw.line([(pad, y), (canvas_size - pad, y)], fill=(r, g, b, 255))

    mask = Image.new("L", (canvas_size, canvas_size), 0)
    mask_draw = ImageDraw.Draw(mask)
    mask_draw.rounded_rectangle(
        [pad, pad, canvas_size - pad, canvas_size - pad],
        radius=radius,
        fill=255,
    )
    bg = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    bg.paste(img, (0, 0), mask)
    draw = ImageDraw.Draw(bg)

    # Outer screen frame
    stroke = max(2, int(canvas_size * 0.07))
    fx0 = int(canvas_size * 0.20)
    fy0 = int(canvas_size * 0.24)
    fx1 = int(canvas_size * 0.80)
    fy1 = int(canvas_size * 0.76)
    draw.rounded_rectangle(
        [fx0, fy0, fx1, fy1],
        radius=max(4, int(canvas_size * 0.08)),
        outline=(255, 255, 255, 240),
        width=stroke,
    )

    # Inner responsive viewport card + adaptive arrows
    ix0 = int(canvas_size * 0.31)
    iy0 = int(canvas_size * 0.35)
    ix1 = int(canvas_size * 0.69)
    iy1 = int(canvas_size * 0.65)
    draw.rounded_rectangle(
        [ix0, iy0, ix1, iy1],
        radius=max(2, int(canvas_size * 0.04)),
        fill=(255, 255, 255, 65),
        outline=(165, 243, 252, 255),
        width=max(1, int(stroke * 0.7)),
    )

    # Four subtle inward/outward corner dots representing screen fit
    dot_r = max(2, int(canvas_size * 0.04))
    cx, cy = canvas_size // 2, canvas_size // 2
    draw.ellipse([cx - dot_r, cy - dot_r, cx + dot_r, cy + dot_r], fill=(255, 255, 255, 255))

    return bg.resize((size, size), Image.Resampling.LANCZOS)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for size in SIZES:
        icon = draw_icon(size)
        icon.save(OUT_DIR / f"icon-{size}.png", "PNG")
    print(f"Generated {len(SIZES)} icons in {OUT_DIR}")


if __name__ == "__main__":
    main()
