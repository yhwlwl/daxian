#!/usr/bin/env python3
"""
V5.5 Swiss Christmas Market & Snow Country Train Offline Asset Processor & QA Tool.

Uses Pillow + pure-Python BFS flood-fill (zero numpy dependency) to:
1. Chroma-key #00FF00 backgrounds + interior holes + green edge despill.
2. Slice 4x2 (8-frame) and 2x2 (4-frame) sprite sheets into 384x384 RGBA WebPs
   with height normalization, horizontal centroid alignment (cx=192), and locked vertical baseline.
3. Slice 3x2 market props into trimmed transparent RGBA WebPs.
4. Cut out the #00FF00 window pane in `v55_train_cabin_lit`, measure normalized window rect,
   and synthesize matching calibrated `train_cabin_dark.webp`.
5. Generate M08 `prop_talisman_swiss_overlay.webp` (cinnamon wine water-halo + frost crystal rim).
6. Verify every output WebP in `public/assets/v55/`, emit `docs/V55_ASSET_MANIFEST.json`,
   and render visual QA contact sheets into `<qa_dir>`.
"""

import argparse
import glob
import json
import math
import os
from collections import deque
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DEFAULT_RAW_DIRS = [
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/c46eaa04-e438-4668-b88e-e6824c959128",
    "/home/antigravity/upload",
    os.path.join(REPO_ROOT, "generated_images_v55"),
]
OUT_DIR = os.path.join(REPO_ROOT, "public", "assets", "v55")
MANIFEST_PATH = os.path.join(REPO_ROOT, "docs", "V55_ASSET_MANIFEST.json")
DEFAULT_QA_DIR = (
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/"
    "c46eaa04-e438-4668-b88e-e6824c959128/scratch/qa_sheets"
)


def find_raw_file(stem: str, search_dirs: list[str]) -> str | None:
    """Locate raw image matching `<stem>.(png|jpg|jpeg|webp)` or `<stem>_*.(png|jpg|jpeg|webp)`."""
    candidates: list[str] = []
    for d in search_dirs:
        if not os.path.isdir(d):
            continue
        for ext in ("png", "jpg", "jpeg", "webp"):
            p_exact = os.path.join(d, f"{stem}.{ext}")
            if os.path.isfile(p_exact):
                candidates.append(p_exact)
            candidates.extend(glob.glob(os.path.join(d, f"{stem}_*.{ext}")))
    if not candidates:
        return None
    candidates.sort(key=lambda p: os.path.getmtime(p), reverse=True)
    return candidates[0]


def chroma_key_green(im_rgb: Image.Image, soft_thresh: int = 38, inner_thresh: int = 92) -> Image.Image:
    """BFS flood-fill + enclosed-hole #00FF00 chroma-key removal with smooth despill."""
    im = im_rgb.convert("RGBA")
    w, h = im.size
    px = im.load()

    def g_score(r: int, g: int, b: int) -> float:
        return (g - max(r, b)) - 0.22 * abs(r - b)

    visited = bytearray(w * h)
    is_bg = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()

    def try_seed(x: int, y: int, thresh: float) -> None:
        idx = y * w + x
        if visited[idx]:
            return
        r, g, b, _ = px[x, y]
        if g_score(r, g, b) > thresh and g > 90:
            visited[idx] = 1
            is_bg[idx] = 1
            q.append((x, y))

    for x in range(w):
        try_seed(x, 0, soft_thresh)
        try_seed(x, h - 1, soft_thresh)
    for y in range(h):
        try_seed(0, y, soft_thresh)
        try_seed(w - 1, y, soft_thresh)

    # Seed enclosed pure bright green pockets (e.g., between arms/tools/hooves)
    for y in range(h):
        row = y * w
        for x in range(w):
            if visited[row + x]:
                continue
            r, g, b, _ = px[x, y]
            if g > 175 and (g - max(r, b)) > inner_thresh and r < 130 and b < 130:
                visited[row + x] = 1
                is_bg[row + x] = 1
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                nidx = ny * w + nx
                if not visited[nidx]:
                    r, g, b, _ = px[nx, ny]
                    if g_score(r, g, b) > 26 and g > 75:
                        visited[nidx] = 1
                        is_bg[nidx] = 1
                        q.append((nx, ny))

    # Distance ring from transparent background for anti-aliased edge despill
    near = bytearray(w * h)
    for idx in range(w * h):
        if is_bg[idx]:
            near[idx] = 1

    for radius in range(1, 5):
        to_mark: list[int] = []
        for y in range(1, h - 1):
            row = y * w
            for x in range(1, w - 1):
                idx = row + x
                if near[idx] == 0:
                    if (
                        near[idx - 1] == radius
                        or near[idx + 1] == radius
                        or near[idx - w] == radius
                        or near[idx + w] == radius
                    ):
                        to_mark.append(idx)
        for idx in to_mark:
            near[idx] = radius + 1

    for y in range(h):
        row = y * w
        for x in range(w):
            idx = row + x
            lvl = near[idx]
            if lvl == 1:
                px[x, y] = (0, 0, 0, 0)
            elif lvl >= 2:
                r, g, b, a = px[x, y]
                gs = g - max(r, b)
                if gs > 4:
                    if lvl == 2:
                        alpha_factor = max(0.0, min(1.0, 1.0 - (gs - 4) / 40.0))
                        a = int(a * alpha_factor)
                    elif lvl == 3 and gs > 16:
                        alpha_factor = max(0.0, min(1.0, 1.0 - (gs - 16) / 48.0))
                        a = int(a * alpha_factor)
                    strength = 0.96 if lvl == 2 else (0.78 if lvl == 3 else 0.48)
                    target_g = max(r, b)
                    g = max(0, int(g - (g - target_g) * strength))
                    px[x, y] = (r, g, b, a)

    return im


def remove_isolated_specks(im: Image.Image, min_pixels: int = 24) -> Image.Image:
    """Zero out tiny disconnected alpha islands left by JPEG noise."""
    w, h = im.size
    px = im.load()
    seen = bytearray(w * h)
    for y in range(h):
        for x in range(w):
            idx = y * w + x
            if seen[idx] or px[x, y][3] <= 12:
                continue
            comp: list[tuple[int, int]] = []
            q: deque[tuple[int, int]] = deque([(x, y)])
            seen[idx] = 1
            while q:
                cx, cy = q.popleft()
                comp.append((cx, cy))
                for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                    if 0 <= nx < w and 0 <= ny < h:
                        nidx = ny * w + nx
                        if not seen[nidx] and px[nx, ny][3] > 12:
                            seen[nidx] = 1
                            q.append((nx, ny))
            if len(comp) < min_pixels:
                for cx, cy in comp:
                    px[cx, cy] = (0, 0, 0, 0)
    return im


def keep_largest_component(im: Image.Image, alpha_thresh: int = 12) -> Image.Image:
    """Keep only the largest connected opaque component, zeroing stray floating elements."""
    w, h = im.size
    px = im.load()
    seen = bytearray(w * h)
    components: list[list[tuple[int, int]]] = []
    for y in range(h):
        for x in range(w):
            idx = y * w + x
            if seen[idx] or px[x, y][3] <= alpha_thresh:
                continue
            comp: list[tuple[int, int]] = []
            q: deque[tuple[int, int]] = deque([(x, y)])
            seen[idx] = 1
            while q:
                cx, cy = q.popleft()
                comp.append((cx, cy))
                for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                    if 0 <= nx < w and 0 <= ny < h:
                        nidx = ny * w + nx
                        if not seen[nidx] and px[nx, ny][3] > alpha_thresh:
                            seen[nidx] = 1
                            q.append((nx, ny))
            components.append(comp)
    if len(components) <= 1:
        return im
    largest = max(components, key=len)
    keep_mask = bytearray(w * h)
    for cx, cy in largest:
        keep_mask[cy * w + cx] = 1
    for y in range(h):
        row = y * w
        for x in range(w):
            if not keep_mask[row + x] and px[x, y][3] > 0:
                px[x, y] = (0, 0, 0, 0)
    return im


def despill_yellow_green_trails(im: Image.Image) -> Image.Image:
    """Attenuate translucent yellow-green splash/motion smears from green-screen capture."""
    w, h = im.size
    px = im.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a <= 0:
                continue
            if g > b + 35 and g >= r - 8:
                gm = g - max(r, b)
                if gm > 8 or (r > 120 and g > 145 and b < 105 and g - b > 60):
                    excess = max(gm - 8, (g - b - 35) * 0.55)
                    factor = max(0.0, min(1.0, 1.0 - excess / 26.0))
                    na = int(a * factor)
                    ng = min(g, max(r, b))
                    if na <= 8:
                        px[x, y] = (0, 0, 0, 0)
                    else:
                        px[x, y] = (r, ng, b, na)
    return im


def neutralize_counter_glass_green(im: Image.Image) -> Image.Image:
    """Neutralize green glare/reflections inside glass display showcase of market_counter_fg."""
    w, h = im.size
    px = im.load()
    x0, x1 = int(w * 0.43), int(w * 0.96)
    y0, y1 = int(h * 0.22), int(h * 0.64)
    for y in range(y0, y1):
        for x in range(x0, x1):
            r, g, b, a = px[x, y]
            if a <= 0:
                continue
            m = max(r, b)
            if g > m + 6:
                mn = min(r, b)
                ng = min(g, mn + int((m - mn) * 0.55))
                na = a
                if g - b > 35 and r < 170:
                    na = int(a * max(0.2, min(1.0, 1.0 - (g - b - 35) / 85.0)))
                px[x, y] = (r, ng, b, na)
    return im


def alpha_centroid_and_bbox(im: Image.Image) -> tuple[float, float, tuple[int, int, int, int]] | None:
    bbox = im.getbbox()
    if not bbox:
        return None
    x0, y0, x1, y1 = bbox
    px = im.load()
    sum_w = 0.0
    sum_x = 0.0
    sum_y = 0.0
    for y in range(y0, y1):
        for x in range(x0, x1):
            a = px[x, y][3]
            if a > 20:
                sum_w += a
                sum_x += x * a
                sum_y += y * a
    if sum_w <= 1.0:
        return None
    return (sum_x / sum_w, sum_y / sum_w, bbox)


def normalize_cell_to_384(
    cell: Image.Image,
    anchor_mode: str = "foot_362",
    target_h_cap: int = 356,
    keep_largest: bool = False,
    despill_yg: bool = False,
) -> Image.Image:
    """Normalize trimmed cell onto 384x384 RGBA canvas with aligned X centroid & vertical baseline."""
    keyed = remove_isolated_specks(chroma_key_green(cell))
    if despill_yg:
        keyed = remove_isolated_specks(despill_yellow_green_trails(keyed))
    if keep_largest:
        keyed = keep_largest_component(keyed)
    stats = alpha_centroid_and_bbox(keyed)
    if not stats:
        return Image.new("RGBA", (384, 384), (0, 0, 0, 0))
    cx, cy, (x0, y0, x1, y1) = stats
    crop = keyed.crop((x0, y0, x1, y1))
    cw, ch = crop.size
    # Guard aspect so extremely wide arms/props still fit horizontally inside 368px
    scale = min(target_h_cap / max(1, ch), 366.0 / max(1, cw))
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = crop.resize((nw, nh), Image.Resampling.LANCZOS)

    rel_cx = (cx - x0) * scale
    rel_cy = (cy - y0) * scale
    ox = int(round(192.0 - rel_cx))
    ox = max(4, min(384 - nw - 4, ox))

    if anchor_mode == "center":
        oy = int(round(192.0 - rel_cy))
    elif anchor_mode == "bottom_376":
        oy = 376 - nh
    elif anchor_mode == "seat_360":
        oy = 360 - nh
    else:  # foot_362
        oy = 362 - nh
    oy = max(4, min(384 - nh - 2, oy))

    canvas = Image.new("RGBA", (384, 384), (0, 0, 0, 0))
    canvas.alpha_composite(resized, (ox, oy))
    return canvas


def process_grid_sheet(
    raw_path: str,
    out_folder: str,
    cols: int,
    rows: int,
    anchor_mode: str,
    target_h_cap: int = 354,
    clean_frames: set[int] | None = None,
    despill_yg: bool = False,
) -> list[str]:
    im = Image.open(raw_path).convert("RGB")
    w, h = im.size
    os.makedirs(out_folder, exist_ok=True)
    saved: list[str] = []
    # Trim inner 1% cell edge to avoid touching adjacent cell borders
    cell_w = w / cols
    cell_h = h / rows
    idx = 1
    for r in range(rows):
        for c in range(cols):
            pad_x = int(cell_w * 0.01)
            pad_y = int(cell_h * 0.01)
            x0 = int(round(c * cell_w)) + pad_x
            y0 = int(round(r * cell_h)) + pad_y
            x1 = int(round((c + 1) * cell_w)) - pad_x
            y1 = int(round((r + 1) * cell_h)) - pad_y
            cell = im.crop((x0, y0, x1, y1))
            frame = normalize_cell_to_384(
                cell,
                anchor_mode=anchor_mode,
                target_h_cap=target_h_cap,
                keep_largest=bool(clean_frames and idx in clean_frames),
                despill_yg=despill_yg,
            )
            out_path = os.path.join(out_folder, f"{idx:02d}.webp")
            frame.save(out_path, "WEBP", quality=92, method=6)
            saved.append(out_path)
            idx += 1
    return saved


def process_cutout_layer(
    raw_path: str,
    out_path: str,
    max_width: int = 1600,
    neutralize_counter_glass: bool = False,
) -> dict:
    im = Image.open(raw_path).convert("RGB")
    if im.width > max_width:
        nh = int(round(im.height * (max_width / im.width)))
        im = im.resize((max_width, nh), Image.Resampling.LANCZOS)
    keyed = remove_isolated_specks(chroma_key_green(im), min_pixels=48)
    if neutralize_counter_glass:
        keyed = neutralize_counter_glass_green(keyed)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    keyed.save(out_path, "WEBP", quality=92, method=6)
    return {"width": keyed.width, "height": keyed.height}


def process_opaque_backdrop(raw_path: str, out_path: str, max_width: int = 1600) -> dict:
    im = Image.open(raw_path).convert("RGB")
    if im.width > max_width:
        nh = int(round(im.height * (max_width / im.width)))
        im = im.resize((max_width, nh), Image.Resampling.LANCZOS)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    im.save(out_path, "WEBP", quality=90, method=6)
    return {"width": im.width, "height": im.height}


def process_train_cabin(raw_lit_path: str, out_lit_path: str, out_dark_path: str, max_width: int = 1600) -> dict:
    """Cut out #00FF00 interior window pane, measure normalized window rect, and generate dark cabin variant."""
    im = Image.open(raw_lit_path).convert("RGB")
    if im.width > max_width:
        nh = int(round(im.height * (max_width / im.width)))
        im = im.resize((max_width, nh), Image.Resampling.LANCZOS)

    lit = chroma_key_green(im, soft_thresh=34, inner_thresh=70)
    w, h = lit.size
    px = lit.load()

    # Measure transparent window bounding box (inside central 10%..90% X, 5%..72% Y)
    min_wx, min_wy = w, h
    max_wx, max_wy = 0, 0
    trans_count = 0
    for y in range(int(h * 0.04), int(h * 0.78)):
        for x in range(int(w * 0.08), int(w * 0.92)):
            if px[x, y][3] < 24:
                trans_count += 1
                if x < min_wx:
                    min_wx = x
                if x > max_wx:
                    max_wx = x
                if y < min_wy:
                    min_wy = y
                if y > max_wy:
                    max_wy = y

    if trans_count < (w * h * 0.04):
        win_rect = {"x": 0.16, "y": 0.08, "w": 0.68, "h": 0.50}
    else:
        win_rect = {
            "x": round(min_wx / w, 4),
            "y": round(min_wy / h, 4),
            "w": round((max_wx - min_wx) / w, 4),
            "h": round((max_wy - min_wy) / h, 4),
        }

    os.makedirs(os.path.dirname(out_lit_path), exist_ok=True)
    lit.save(out_lit_path, "WEBP", quality=92, method=6)

    # Synthesize calibrated cool-moonlight dark cabin variant sharing exact geometry & alpha mask
    alpha = lit.getchannel("A")
    rgb = lit.convert("RGB")
    dark_rgb = ImageEnhance.Brightness(rgb).enhance(0.42)
    dark_rgb = ImageEnhance.Color(dark_rgb).enhance(0.65)
    # Cool moonlight tint
    tint = Image.new("RGB", (w, h), (42, 68, 114))
    dark_rgb = Image.blend(dark_rgb, tint, 0.24)
    dark = dark_rgb.convert("RGBA")
    dark.putalpha(alpha)
    dark.save(out_dark_path, "WEBP", quality=92, method=6)

    return {"width": w, "height": h, "windowRect": win_rect}


def generate_talisman_swiss_overlay(out_path: str) -> None:
    """
    Generate M08: translucent cinnamon mulled-wine water-halo + delicate edge winter frost
    overlay (320x480 RGBA WebP) that composites cleanly over both hand-drawn & blank talismans.
    """
    w, h = 320, 480
    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = overlay.load()

    # 1. Warm cinnamon mulled-wine droplet contact & subtle capillary ring (lower-right area)
    cx, cy = 224.0, 328.0
    for y in range(h):
        for x in range(w):
            dx = (x - cx) / 56.0
            dy = (y - cy) / 62.0
            dist = math.sqrt(dx * dx + dy * dy)
            wobble = 0.08 * math.sin(math.atan2(dy, dx) * 5.0 + 0.6)
            d = dist + wobble
            if d < 1.08:
                # Inner translucent amber stain + darker cinnamon meniscus rim
                rim = math.exp(-((d - 0.88) ** 2) / 0.015)
                fill = max(0.0, 1.0 - d) * 0.45
                alpha = min(215, int((fill * 0.65 + rim * 0.72) * 235))
                r = int(172 - rim * 42)
                g = int(68 - rim * 24)
                b = int(34 - rim * 12)
                px[x, y] = (r, g, b, alpha)

    # Secondary tiny splash droplet nearby
    sx, sy = 258.0, 272.0
    for y in range(245, 300):
        for x in range(235, 285):
            dist = math.hypot((x - sx) / 14.0, (y - sy) / 16.0)
            if dist < 1.0:
                rim = math.exp(-((dist - 0.8) ** 2) / 0.03)
                alpha = min(195, int((0.38 * (1.0 - dist) + 0.65 * rim) * 210))
                px[x, y] = (164, 62, 32, alpha)

    # 2. Delicate crystalline frost rim around outer paper edges
    frost = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    fpx = frost.load()
    for y in range(h):
        for x in range(w):
            edge_dist = min(x, w - 1 - x, y, h - 1 - y)
            if edge_dist < 28:
                wave = (
                    math.sin(x * 0.19 + y * 0.11)
                    + math.cos(y * 0.23 - x * 0.09)
                    + 0.5 * math.sin((x + y) * 0.41)
                )
                reach = 11.0 + (wave + 2.5) * 3.4
                if edge_dist < reach:
                    strength = max(0.0, min(1.0, 1.0 - edge_dist / reach))
                    a = int(strength * strength * 175)
                    fpx[x, y] = (232, 245, 255, a)
    frost = frost.filter(ImageFilter.GaussianBlur(radius=0.8))
    overlay.alpha_composite(frost)

    # Add a few crisp ice-crystal star specks near corners
    draw = ImageDraw.Draw(overlay)
    for (fx, fy, rad) in ((24, 24, 6), (294, 28, 7), (26, 452, 7), (292, 448, 6), (288, 148, 4)):
        draw.line((fx - rad, fy, fx + rad, fy), fill=(246, 252, 255, 190), width=1)
        draw.line((fx, fy - rad, fx, fy + rad), fill=(246, 252, 255, 190), width=1)
        d2 = int(rad * 0.65)
        draw.line((fx - d2, fy - d2, fx + d2, fy + d2), fill=(228, 244, 255, 150), width=1)
        draw.line((fx - d2, fy + d2, fx + d2, fy - d2), fill=(228, 244, 255, 150), width=1)

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    overlay.save(out_path, "WEBP", quality=92, method=6)


def make_contact_sheet(paths: list[str], out_path: str, cols: int = 4, bg=(38, 46, 62)) -> None:
    if not paths:
        return
    rows = math.ceil(len(paths) / cols)
    cell = 240
    sheet = Image.new("RGB", (cols * cell, rows * cell), bg)
    draw = ImageDraw.Draw(sheet)
    for i, p in enumerate(paths):
        if not os.path.isfile(p):
            continue
        im = Image.open(p).convert("RGBA")
        im.thumbnail((cell - 16, cell - 24), Image.Resampling.LANCZOS)
        r = i // cols
        c = i % cols
        ox = c * cell + (cell - im.width) // 2
        oy = r * cell + (cell - im.height - 16) // 2
        tile = Image.new("RGBA", (im.width, im.height), bg + (255,))
        tile.alpha_composite(im)
        sheet.paste(tile.convert("RGB"), (ox, oy))
        draw.text((c * cell + 8, (r + 1) * cell - 18), os.path.basename(p), fill=(240, 226, 188))
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    sheet.save(out_path, "PNG")


def verify_all_webps(root_dir: str) -> tuple[int, list[str]]:
    count = 0
    errors: list[str] = []
    for dirpath, _, filenames in os.walk(root_dir):
        for fn in sorted(filenames):
            if not fn.endswith(".webp"):
                continue
            fp = os.path.join(dirpath, fn)
            count += 1
            try:
                with Image.open(fp) as im:
                    im.verify()
                with Image.open(fp) as im2:
                    im2.load()
            except Exception as exc:
                errors.append(f"{fp}: {exc}")
    return count, errors


def main() -> None:
    parser = argparse.ArgumentParser(description="Process V5.5 generated assets into public/assets/v55/")
    parser.add_argument("--raw-dir", action="append", default=[], help="Additional raw asset search directory")
    parser.add_argument("--qa-dir", default=DEFAULT_QA_DIR, help="Output directory for QA contact sheets")
    args = parser.parse_args()

    search_dirs = list(args.raw_dir) + DEFAULT_RAW_DIRS
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(args.qa_dir, exist_ok=True)

    manifest: dict = {"present": [], "missing": [], "trainWindowRect": {"x": 0.16, "y": 0.08, "w": 0.68, "h": 0.50}}

    # Always generate deterministic M08 cinnamon/frost talisman overlay
    m08_path = os.path.join(OUT_DIR, "props", "prop_talisman_swiss_overlay.webp")
    generate_talisman_swiss_overlay(m08_path)
    manifest["present"].append("props/prop_talisman_swiss_overlay.webp")

    # 1. Opaque backgrounds
    opaque_specs = [
        ("v55_market_street_bg", "market/market_street_bg.webp"),
        ("v55_train_platform_board", "train/train_platform_board.webp"),
        ("v55_train_bg_far_peaks", "train/train_bg_far_peaks.webp"),
        ("v55_train_mid_town", "train/train_mid_town.webp"),
        ("v55_train_mid_viaduct", "train/train_mid_viaduct.webp"),
        ("v55_train_mid_alps", "train/train_mid_alps.webp"),
        ("v55_train_tunnel_mouth", "train/train_tunnel_mouth.webp"),
        ("v55_train_exterior_night", "train/train_exterior_night.webp"),
    ]
    for stem, rel in opaque_specs:
        raw = find_raw_file(stem, search_dirs)
        if raw:
            process_opaque_backdrop(raw, os.path.join(OUT_DIR, rel))
            manifest["present"].append(rel)
        else:
            manifest["missing"].append(stem)

    # 2. Cutout environment layers
    cutout_specs = [
        ("v55_market_counter_fg", "market/market_counter_fg.webp"),
        ("v55_market_eaves_fg", "market/market_eaves_fg.webp"),
        ("v55_train_table_fg", "train/train_table_fg.webp"),
        ("v55_train_window_sash", "train/train_window_sash.webp"),
        ("v55_train_fg_trees", "train/train_fg_trees.webp"),
        ("v55_prop_london_ticket", "props/prop_london_ticket.webp"),
    ]
    for stem, rel in cutout_specs:
        raw = find_raw_file(stem, search_dirs)
        if raw:
            max_w = 512 if "ticket" in stem else 1600
            process_cutout_layer(
                raw,
                os.path.join(OUT_DIR, rel),
                max_width=max_w,
                neutralize_counter_glass=(stem == "v55_market_counter_fg"),
            )
            manifest["present"].append(rel)
        else:
            manifest["missing"].append(stem)

    # 3. Train cabin lit & dark with real window cutout
    raw_cabin = find_raw_file("v55_train_cabin_lit", search_dirs)
    if raw_cabin:
        res = process_train_cabin(
            raw_cabin,
            os.path.join(OUT_DIR, "train/train_cabin_lit.webp"),
            os.path.join(OUT_DIR, "train/train_cabin_dark.webp"),
        )
        manifest["trainWindowRect"] = res["windowRect"]
        manifest["present"].extend(["train/train_cabin_lit.webp", "train/train_cabin_dark.webp"])
    else:
        manifest["missing"].append("v55_train_cabin_lit")

    # 4. 3x2 Market props grid with per-column pure-green valley split (preserves cake box bow!)
    raw_props = find_raw_file("v55_market_props", search_dirs)
    if raw_props:
        prop_names = [
            "prop_vulgar_cash_front.webp",
            "prop_vulgar_cash_back.webp",
            "prop_wine_kettle.webp",
            "prop_mulled_wine_cup.webp",
            "prop_cake_box.webp",
            "prop_cup_coaster.webp",
        ]
        im = Image.open(raw_props).convert("RGB")
        px_p = im.load()
        cw = im.width / 3.0
        split_ys: list[int] = []
        y_start = int(im.height * 0.35)
        y_end = int(im.height * 0.65)
        for col in range(3):
            cx0 = int(round(col * cw))
            cx1 = min(im.width, int(round((col + 1) * cw)))
            best_run: tuple[int, int] = (0, im.height // 2)
            cur_len = 0
            cur_start = y_start
            for y in range(y_start, y_end):
                is_pure_green_row = True
                for x in range(cx0, cx1, 2):
                    rr, gg, bb = px_p[x, y]
                    if not (gg > 140 and (gg - max(rr, bb)) > 35):
                        is_pure_green_row = False
                        break
                if is_pure_green_row:
                    if cur_len == 0:
                        cur_start = y
                    cur_len += 1
                    if cur_len > best_run[0]:
                        best_run = (cur_len, cur_start + cur_len // 2)
                else:
                    cur_len = 0
            split_ys.append(best_run[1] if best_run[0] > 0 else im.height // 2)

        props_dir = os.path.join(OUT_DIR, "props")
        os.makedirs(props_dir, exist_ok=True)
        prop_outs: list[str] = []
        for idx, pname in enumerate(prop_names):
            r = idx // 3
            c = idx % 3
            cx0 = int(round(c * cw))
            cx1 = min(im.width, int(round((c + 1) * cw)))
            sy = split_ys[c]
            y0, y1 = (0, sy) if r == 0 else (sy, im.height)
            cell = im.crop((cx0, y0, cx1, y1))
            keyed = keep_largest_component(remove_isolated_specks(chroma_key_green(cell)))
            bbox = keyed.getbbox()
            if bbox:
                keyed = keyed.crop(bbox)
            out_p = os.path.join(props_dir, pname)
            keyed.save(out_p, "WEBP", quality=92, method=6)
            prop_outs.append(out_p)
            manifest["present"].append(f"props/{pname}")
        make_contact_sheet(prop_outs, os.path.join(args.qa_dir, "qa_market_props.png"), cols=3)
    else:
        manifest["missing"].append("v55_market_props")

    # 5. Sprite sheets (4x2 and 2x2)
    clean_frame_map: dict[str, set[int]] = {
        "v55_rabbit_market_a": {3, 4, 5},
        "v55_rabbit_market_b": {2, 3},
        "v55_penguin_market_a": {5},
        "v55_penguin_market_b": {1, 2, 5, 6},
        "v55_rabbit_train_a": {7, 8},
        "v55_pig_return_a": set(range(1, 9)),
    }
    sheet_specs = [
        ("v55_vendor_sheet_a", "vendor_a", 4, 2, "bottom_376", 358),
        ("v55_vendor_sheet_b", "vendor_b", 4, 2, "bottom_376", 358),
        ("v55_npc_sausage", "npc_sausage", 2, 2, "bottom_376", 356),
        ("v55_npc_scarf", "npc_scarf", 2, 2, "bottom_376", 356),
        ("v55_npc_nutcracker", "npc_nutcracker", 2, 2, "bottom_376", 356),
        ("v55_rabbit_market_a", "rabbit_market_a", 4, 2, "foot_362", 354),
        ("v55_rabbit_market_b", "rabbit_market_b", 4, 2, "foot_362", 354),
        ("v55_penguin_market_a", "penguin_market_a", 4, 2, "foot_362", 336),
        ("v55_penguin_market_b", "penguin_market_b", 4, 2, "foot_362", 336),
        ("v55_rabbit_train_a", "rabbit_train_a", 4, 2, "seat_360", 352),
        ("v55_rabbit_train_b", "rabbit_train_b", 4, 2, "seat_360", 352),
        ("v55_penguin_train_a", "penguin_train_a", 4, 2, "seat_360", 336),
        ("v55_penguin_train_b", "penguin_train_b", 4, 2, "seat_360", 336),
        ("v55_pig_return_a", "pig_return_a", 4, 2, "center", 330),
        ("v55_pig_return_b", "pig_return_b", 4, 2, "foot_362", 320),
    ]
    for stem, folder, cols, rows, anchor, cap in sheet_specs:
        raw = find_raw_file(stem, search_dirs)
        if raw:
            saved = process_grid_sheet(
                raw,
                os.path.join(OUT_DIR, folder),
                cols,
                rows,
                anchor,
                cap,
                clean_frames=clean_frame_map.get(stem),
                despill_yg=(stem == "v55_pig_return_a"),
            )
            make_contact_sheet(saved, os.path.join(args.qa_dir, f"qa_{folder}.png"), cols=cols)
            for p in saved:
                manifest["present"].append(f"{folder}/{os.path.basename(p)}")
        else:
            manifest["missing"].append(stem)

    total_webp, errors = verify_all_webps(OUT_DIR)
    manifest["totalWebpCount"] = total_webp
    manifest["corruptErrors"] = errors

    os.makedirs(os.path.dirname(MANIFEST_PATH), exist_ok=True)
    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    win_rect_path = os.path.join(REPO_ROOT, "src", "game", "v55WindowRect.json")
    with open(win_rect_path, "w", encoding="utf-8") as f:
        json.dump(manifest["trainWindowRect"], f, indent=2)
        f.write("\n")

    print(
        f"Processed V5.5 assets: {total_webp} valid WebPs, {len(errors)} errors, "
        f"{len(manifest['missing'])} raw sheets still missing."
    )
    if errors:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
