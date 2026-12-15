"""Render reproducible documentation previews of Fundi's current React page layout."""

from __future__ import annotations

import json
from decimal import Decimal
from pathlib import Path
from typing import Final

from PIL import Image, ImageDraw, ImageFont

from fundi_engine import assess

ROOT: Final[Path] = Path(__file__).resolve().parents[1]
PUBLIC: Final[Path] = ROOT / "app" / "public"
OUTPUT: Final[Path] = ROOT / "docs" / "snapshots"
BACKGROUND: Final[str] = "#f4f6f2"
INK: Final[str] = "#17251f"
MUTED: Final[str] = "#78827c"
LINE: Final[str] = "#e2e8e1"
GREEN: Final[str] = "#0f3d2e"
PAPER: Final[str] = "#ffffff"
FONT_REGULAR: Final[str] = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FONT_BOLD: Final[str] = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def font(size: int, *, bold: bool = False) -> ImageFont.FreeTypeFont:
    """Load a system sans-serif font for consistent PNG output."""
    return ImageFont.truetype(FONT_BOLD if bold else FONT_REGULAR, size)


def rounded(
    draw: ImageDraw.ImageDraw,
    bounds: tuple[int, int, int, int],
    fill: str,
    radius: int,
    outline: str | None = None,
    width: int = 1,
) -> None:
    """Draw a rounded rectangle using the shared visual palette."""
    draw.rounded_rectangle(bounds, radius=radius, fill=fill, outline=outline, width=width)


def write(
    draw: ImageDraw.ImageDraw,
    xy: tuple[int, int],
    value: str,
    size: int,
    fill: str = INK,
    bold: bool = False,
) -> None:
    """Draw one baseline-aligned text row."""
    draw.text(xy, value, font=font(size, bold=bold), fill=fill)


def wrap_lines(value: str, max_chars: int) -> list[str]:
    """Wrap prose for fixed-width preview panels."""
    words = value.split()
    lines: list[str] = []
    current = ""
    for word in words:
        candidate = f"{current} {word}".strip()
        if len(candidate) > max_chars and current:
            lines.append(current)
            current = word
        else:
            current = candidate
    if current:
        lines.append(current)
    return lines


def paragraph(
    draw: ImageDraw.ImageDraw,
    xy: tuple[int, int],
    value: str,
    max_chars: int,
    size: int = 14,
    fill: str = MUTED,
    line_gap: int = 9,
) -> int:
    """Draw wrapped paragraph copy and return the ending y-coordinate."""
    x, y = xy
    for line in wrap_lines(value, max_chars):
        write(draw, (x, y), line, size, fill)
        y += size + line_gap
    return y


def draw_logo(canvas: Image.Image, logo: Image.Image, left: int, top: int, size: int) -> None:
    """Paste the official logo as a composited image layer."""
    icon = logo.resize((size, size), Image.Resampling.LANCZOS).convert("RGBA")
    canvas.alpha_composite(icon, (left, top))


def draw_header(canvas: Image.Image, logo: Image.Image, width: int, *, mobile: bool) -> int:
    """Draw the responsive application top bar."""
    draw = ImageDraw.Draw(canvas)
    pad = 18 if mobile else 80
    y = 18 if mobile else 40
    size = 42 if mobile else 42
    draw_logo(canvas, logo, pad, y, size)
    write(draw, (pad + size + 12, y + 7), "Fundi", 23 if mobile else 25, INK, True)
    status_x = width - (110 if mobile else 230)
    draw.ellipse((status_x, y + 17, status_x + 7, y + 24), fill="#91ae5a")
    write(draw, (status_x + 14, y + 10), "Online", 12, MUTED, True)
    if not mobile:
        rounded(draw, (width - 145, y + 3, width - 80, y + 38), "#ffffff", 9, LINE)
        write(draw, (width - 132, y + 12), "EN  ▾", 11, "#536058", True)
    draw.line((pad, y + 62, width - pad, y + 62), fill=LINE, width=1)
    return y + 92


def draw_hero(
    canvas: Image.Image,
    start_y: int,
    width: int,
    *,
    mobile: bool,
) -> int:
    """Draw the product introduction and local-processing callout."""
    draw = ImageDraw.Draw(canvas)
    left = 18 if mobile else 134
    write(draw, (left, start_y), "E L E C T R O N I C   W A S T E   D I S P O S I T I O N", 10, "#859087", True)
    write(draw, (left, start_y + 30), "Fundi", 48 if mobile else 55, "#14251d", True)
    sub = "A safer next step for electronics"
    write(draw, (left, start_y + 91), sub, 17 if mobile else 22, "#8a968d", True)
    body = "Identify a device, check its safe next step, and find a suitable local route — even when you are offline."
    bottom = paragraph(draw, (left, start_y + 137), body, 44 if mobile else 70, 13 if mobile else 14, "#77827a", 8)
    if not mobile:
        card_x = width - 336
        rounded(draw, (card_x, start_y + 61, card_x + 202, start_y + 136), "#e9eee7", 13, "#dfe7dc")
        rounded(draw, (card_x + 14, start_y + 78, card_x + 51, start_y + 116), "#d8e7cf", 11)
        write(draw, (card_x + 24, start_y + 85), "◎", 23, "#315b3c", True)
        write(draw, (card_x + 64, start_y + 81), "On-device", 13, INK, True)
        write(draw, (card_x + 64, start_y + 103), "Photo · models · rules", 10, MUTED)
        return start_y + 194
    return max(bottom, start_y + 180) + 26


def draw_camera(draw: ImageDraw.ImageDraw, box: tuple[int, int, int, int], *, sample: bool = False) -> None:
    """Draw the camera preview surface and focus corners."""
    x1, y1, x2, y2 = box
    rounded(draw, box, "#edf1eb", 13)
    rounded(draw, (x1 + 1, y1 + 1, x2 - 1, y2 - 1), "#f2f5ef", 13)
    center = (x1 + x2) // 2
    top = (y1 + y2) // 2
    rounded(draw, (center - 30, top - 30, center + 30, top + 30), "#eef3eb", 17, "#d4dfd1")
    draw.rounded_rectangle((center - 14, top - 8, center + 14, top + 11), radius=4, outline="#52735a", width=2)
    draw.rectangle((center - 8, top - 12, center + 2, top - 8), outline="#52735a", width=2)
    draw.ellipse((center - 5, top - 4, center + 7, top + 8), outline="#52735a", width=2)
    title = "Example device image" if sample else "Camera preview"
    hint = "Smartphone · assessment fixture" if sample else "Frame one electronic device clearly"
    write(draw, (center - 94, top + 47), title, 13, "#526359", True)
    write(draw, (center - 118, top + 73), hint, 10, "#98a198")
    corner = "#b5dc8e"
    draw_focus_corners(draw, box)


def draw_focus_corners(draw: ImageDraw.ImageDraw, box: tuple[int, int, int, int]) -> None:
    """Draw four camera framing corners around the preview surface."""
    x1, y1, x2, y2 = box
    corner, length, width = "#1f7a56", 20, 2
    corners = (
        ((x1 + 14, y1 + 14), (x1 + 14 + length, y1 + 14)),
        ((x1 + 14, y1 + 14), (x1 + 14, y1 + 14 + length)),
        ((x2 - 14 - length, y1 + 14), (x2 - 14, y1 + 14)),
        ((x2 - 14, y1 + 14), (x2 - 14, y1 + 14 + length)),
        ((x1 + 14, y2 - 14), (x1 + 14 + length, y2 - 14)),
        ((x1 + 14, y2 - 14 - length), (x1 + 14, y2 - 14)),
        ((x2 - 14 - length, y2 - 14), (x2 - 14, y2 - 14)),
        ((x2 - 14, y2 - 14 - length), (x2 - 14, y2 - 14)),
    )
    for start, end in corners:
        draw.line((*start, *end), fill=corner, width=width)


def draw_field_controls(
    draw: ImageDraw.ImageDraw,
    bounds: tuple[int, int, int, int],
    *,
    mobile: bool,
    sample: bool,
    button_bottom: int,
) -> None:
    """Draw condition, region, location, and model-status controls."""
    x1, y1, x2, _ = bounds
    pad = 18 if mobile else 24
    fields_top = button_bottom + 20
    gap = 12
    available = x2 - x1 - 2 * pad
    if mobile:
        location_y = draw_mobile_fields(draw, x1, fields_top, pad, available)
    else:
        location_y = draw_desktop_fields(draw, x1, fields_top, pad, available, gap)
    write(draw, (x1 + pad, location_y), "Use my location" if not sample else "Location not added", 11, "#547a4b", True)
    notice_y = location_y + 29
    notice_h = 50 if mobile else 45
    rounded(draw, (x1 + pad, notice_y, x2 - pad, notice_y + notice_h), "#eff4eb", 8)
    notice = (
        "Example only: this passport uses an illustrative Kenya region pack."
        if sample
        else "Local model files are missing. Add trained ONNX models and build the Rust WASM engine before assessing."
    )
    paragraph(draw, (x1 + pad + 12, notice_y + 10), notice, 58 if mobile else 84, 10, "#5c705b", 5)


def draw_mobile_fields(
    draw: ImageDraw.ImageDraw, x: int, top: int, pad: int, available: int
) -> int:
    """Draw the vertically stacked mobile select controls."""
    field_height = 62
    for index, (label, value) in enumerate((("Device condition", "Dead / not working"), ("Region", "Kenya · KES"))):
        fy = top + index * (field_height + 10)
        write(draw, (x + pad, fy), label, 11, "#7f8a81", True)
        rounded(draw, (x + pad, fy + 20, x + pad + available, fy + 62), "#fbfcfa", 9, "#e2e9e0")
        write(draw, (x + pad + 12, fy + 34), value, 12, "#34473a")
    return top + 2 * (field_height + 10) + 5


def draw_desktop_fields(
    draw: ImageDraw.ImageDraw, x: int, top: int, pad: int, available: int, gap: int
) -> int:
    """Draw the two-column desktop select controls."""
    field_w = (available - gap) // 2
    for index, (label, value) in enumerate((("Device condition", "Dead / not working"), ("Region", "Kenya · KES"))):
        fx = x + pad + index * (field_w + gap)
        write(draw, (fx, top), label, 11, "#7f8a81", True)
        rounded(draw, (fx, top + 20, fx + field_w, top + 62), "#fbfcfa", 9, "#e2e9e0")
        write(draw, (fx + 12, top + 34), value, 12, "#34473a")
    return top + 76


def draw_capture_panel(
    canvas: Image.Image,
    box: tuple[int, int, int, int],
    *,
    mobile: bool,
    sample: bool = False,
) -> None:
    """Draw the camera, condition and region fields, and model availability notice."""
    draw = ImageDraw.Draw(canvas)
    x1, y1, x2, y2 = box
    rounded(draw, box, PAPER, 17, "#e5eae3")
    pad = 24 if not mobile else 18
    write(draw, (x1 + pad, y1 + 24), "01 / IDENTIFY", 10, "#859087", True)
    write(draw, (x1 + pad, y1 + 44), "Capture a device", 21, INK, True)
    write(draw, (x2 - 47, y1 + 29), "01", 24, "#ccd5cc", True)
    camera_top = y1 + 84
    camera_bottom = camera_top + (250 if mobile else 265)
    draw_camera(draw, (x1 + pad, camera_top, x2 - pad, camera_bottom), sample=sample)
    button_top = camera_bottom + 16
    button_right = x1 + pad + (220 if mobile else 198)
    rounded(draw, (x1 + pad, button_top, button_right, button_top + 44), GREEN if sample else "#f3f7ef", 10, None if sample else "#e0e9db")
    write(draw, (x1 + pad + 17, button_top + 14), "Capture device photo" if sample else "Start camera", 11, "#f6faef" if sample else "#34513f", True)
    draw_field_controls(
        draw,
        box,
        mobile=mobile,
        sample=sample,
        button_bottom=button_top + 44,
    )


def draw_empty_panel(draw: ImageDraw.ImageDraw, box: tuple[int, int, int, int]) -> None:
    """Draw the empty-state passport surface shown before a successful assessment."""
    x1, y1, x2, y2 = box
    rounded(draw, box, PAPER, 17, "#e5eae3")
    rounded(draw, (x1 + 40, y1 + 46, x1 + 85, y1 + 91), "#eaf1e6", 14)
    write(draw, (x1 + 52, y1 + 53), "↗", 24, "#4b7450", True)
    write(draw, (x1 + 40, y1 + 122), "02 / DISPOSITION", 10, "#859087", True)
    write(draw, (x1 + 40, y1 + 151), "Your passport will", 29, INK, True)
    write(draw, (x1 + 40, y1 + 188), "appear here.", 29, INK, True)
    paragraph(draw, (x1 + 40, y1 + 246), "Capture a clear photo. The detector, battery classifier, and Rust rules engine run locally in this browser.", 46, 12, "#89938b", 8)
    note_y = y2 - 93
    rounded(draw, (x1 + 40, note_y, x2 - 40, y2 - 36), "#f8faf6", 11, "#e5ece2")
    write(draw, (x1 + 58, note_y + 17), "◉", 21, "#557b50", True)
    write(draw, (x1 + 91, note_y + 14), "Designed for offline use", 11, "#49614d", True)
    write(draw, (x1 + 91, note_y + 34), "Photos are not uploaded by the assessment flow.", 9, "#909a91")


def draw_passport_panel(
    draw: ImageDraw.ImageDraw,
    box: tuple[int, int, int, int],
    result: dict[str, object],
) -> None:
    """Draw the example result returned by the Python reference engine."""
    x1, y1, x2, _ = box
    disposition = result.get("disposition")
    reason = result.get("reason")
    value_minor = result.get("value_minor")
    destinations = result.get("destinations")
    if not isinstance(value_minor, int) or not isinstance(destinations, list):
        raise ValueError("The example engine result has an invalid shape")
    titles = {"HarvestParts": "Recover reusable parts"}
    reasons = {"PartsBeatScrap": "Reusable parts value is preferred to scrap recovery."}
    amount = Decimal(value_minor) / Decimal(100)
    rounded(draw, box, PAPER, 17, "#e5eae3")
    write(draw, (x1 + 27, y1 + 25), "DISPOSITION PASSPORT", 10, "#859087", True)
    write(draw, (x2 - 128, y1 + 25), "Engine 1.0.0", 10, "#9aa39b")
    write(draw, (x1 + 27, y1 + 64), titles.get(str(disposition), str(disposition)), 25, INK, True)
    paragraph(draw, (x1 + 27, y1 + 104), reasons.get(str(reason), str(reason)), 70, 12, "#7f8a82", 7)
    rounded(draw, (x1 + 27, y1 + 153, x2 - 27, y1 + 218), "#eff5ea", 11)
    write(draw, (x1 + 44, y1 + 178), "Indicative local value", 11, "#64745f")
    write(draw, (x2 - 205, y1 + 171), f"Ksh {amount:,.2f}", 22, "#254632", True)
    write(draw, (x1 + 27, y1 + 250), "Suggested destination", 14, INK, True)
    write(draw, (x2 - 92, y1 + 252), f"{len(destinations)} listed", 10, "#929b93")
    rounded(draw, (x1 + 27, y1 + 281, x2 - 27, y1 + 331), "#f8faf7", 8)
    write(draw, (x1 + 41, y1 + 298), "No matching destinations are listed in this region pack.", 10, "#8b958d")
    rounded(draw, (x1 + 27, y1 + 343, x2 - 27, y1 + 393), "#f8faf7", 8)
    write(draw, (x1 + 41, y1 + 360), "No destination coordinates are available in this pack.", 10, "#8b958d")


def draw_pack_status(draw: ImageDraw.ImageDraw, box: tuple[int, int, int, int]) -> None:
    """Draw the active pack version and its illustrative-data status."""
    x1, y1, x2, _ = box
    write(draw, (x1 + 4, y1), "Region pack v1", 9, "#909a91")
    write(draw, (x2 - 260, y1), "Illustrative data — not a market quotation", 9, "#909a91")


def draw_footer(draw: ImageDraw.ImageDraw, left: int, right: int, top: int, *, mobile: bool) -> None:
    """Draw the project footer and prototype safety disclaimer."""
    write(draw, (left, top), "Fundi · Local-first electronic waste guidance", 10, "#9aa39b")
    if mobile:
        write(draw, (left, top + 22), "Model output is guidance, not a safety inspection.", 10, "#9aa39b")
    else:
        write(draw, (right - 333, top), "Model output is guidance, not a safety inspection.", 10, "#9aa39b")


def render_desktop(logo: Image.Image, *, passport: dict[str, object] | None) -> Image.Image:
    """Render the desktop capture screen or example passport screen."""
    width, height = 1600, 1120
    canvas = Image.new("RGBA", (width, height), BACKGROUND)
    y = draw_header(canvas, logo, width, mobile=False)
    y = draw_hero(canvas, y + 16, width, mobile=False)
    left = 134
    gap = 22
    col_left = 630
    col_right = 680
    top = y + 8
    panel_h = 592 if passport else 590
    left_box = (left, top, left + col_left, top + panel_h)
    right_x = left + col_left + gap
    right_box = (right_x, top, right_x + col_right, top + panel_h)
    draw_capture_panel(canvas, left_box, mobile=False, sample=passport is not None)
    draw = ImageDraw.Draw(canvas)
    if passport is not None:
        draw_passport_panel(draw, right_box, passport)
    else:
        draw_empty_panel(draw, right_box)
    draw_pack_status(draw, (right_box[0], right_box[3] + 13, right_box[2], right_box[3] + 30))
    draw_footer(draw, left, width - left, top + panel_h + 55, mobile=False)
    caption = "EXAMPLE ENGINE RESULT · ILLUSTRATIVE TEST DATA" if passport is not None else "FUNDI · INITIAL CAPTURE STATE"
    write(draw, (left, height - 24), caption, 8, "#a0aaa1", True)
    return canvas.convert("RGB")


def render_mobile(logo: Image.Image) -> Image.Image:
    """Render the stacked small-screen capture flow."""
    width, height = 430, 1780
    canvas = Image.new("RGBA", (width, height), BACKGROUND)
    y = draw_header(canvas, logo, width, mobile=True)
    y = draw_hero(canvas, y + 18, width, mobile=True)
    left, right = 18, width - 18
    panel_top = y + 10
    panel_height = 775
    draw_capture_panel(canvas, (left, panel_top, right, panel_top + panel_height), mobile=True)
    result_top = panel_top + panel_height + 20
    draw = ImageDraw.Draw(canvas)
    draw_empty_panel(draw, (left, result_top, right, result_top + 430))
    draw_footer(draw, left, right, result_top + 455, mobile=True)
    write(draw, (left, height - 22), "MOBILE LAYOUT PREVIEW", 8, "#a0aaa1", True)
    return canvas.convert("RGB")


def main() -> None:
    """Generate the desktop, passport, and mobile documentation snapshots."""
    OUTPUT.mkdir(parents=True, exist_ok=True)
    logo_path = PUBLIC / "fundi-logo.png"
    if not logo_path.is_file():
        raise FileNotFoundError(f"Official Fundi logo is missing: {logo_path}")
    logo = Image.open(logo_path).convert("RGBA")
    pack = json.loads((ROOT / "regions" / "KE.json").read_text(encoding="utf-8"))
    request = {
        "class_id": "smartphone",
        "confidence_bp": 8500,
        "swollen_battery_bp": None,
        "condition": "Dead",
        "location": None,
    }
    result = assess(request, pack)
    if result.get("disposition") != "HarvestParts":
        raise ValueError("The documentation example no longer matches the expected engine outcome")
    render_desktop(logo, passport=None).save(OUTPUT / "home-desktop.png", optimize=True)
    render_desktop(logo, passport=result).save(OUTPUT / "passport-example.png", optimize=True)
    render_mobile(logo).save(OUTPUT / "home-mobile.png", optimize=True)
    print(f"Generated 3 Fundi UI snapshots in {OUTPUT}")


if __name__ == "__main__":
    main()
