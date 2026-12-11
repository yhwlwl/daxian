#!/usr/bin/env python3
"""
V5.6A Snow-Night Cabin & Runaway Spell Asset Processor & QA Contact-Sheet Generator.

Processes generated green-screen sprite sheets & optional prop/exterior sheets into
calibrated RGBA WebP assets under `public/assets/v56a/`:
  - `penguin_cabin/01..08.webp` (384x384 RGBA, height-locked across grounded & airborne poses)
  - `rabbit_cabin/01..08.webp`  (384x384 RGBA, body-anchored so flame/stardust wisps never shift centroid)
  - `piggy_cabin/01..08.webp`   (384x384 RGBA, preserves snow-shake spray while locking body scale)
  - `cabin/cabin_bg_cold.webp`  (1440x810 calibrated cold blue-grey unlit Alpine cabin, pixel-locked to warm)
  - `cabin/cabin_bg_warm.webp`  (1440x810 warm glowing fireplace Alpine cabin)
  - `cabin/cabin_door_ext.webp` (optional exterior door if generated; else fallback handled in manifest)
  - `props/prop_cushion.webp`, `prop_teacup.webp`, `prop_book.webp`, `prop_beanie.webp`, `prop_lantern.webp`
    (slices `v56a_cabin_props` if present; otherwise generates clean shaded 3D-style fallback props & reuses V5.5 3D teacup)
"""

import glob
import json
import math
import os
from collections import deque
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
ARTIFACT_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/66b03c74-74a9-4552-9e0b-99352e3c73c1"
SEARCH_DIRS = [
    ARTIFACT_DIR,
    "/home/antigravity/upload",
    os.path.join(REPO_ROOT, "generated_images_v56a"),
]
OUT_DIR = os.path.join(REPO_ROOT, "public", "assets", "v56a")
QA_DIR = os.path.join(ARTIFACT_DIR, "scratch", "qa_v56a")
MANIFEST_PATH = os.path.join(REPO_ROOT, "docs", "V56A_ASSET_MANIFEST.json")


def find_raw_file(stem: str) -> str | None:
    candidates: list[str] = []
    for d in SEARCH_DIRS:
        if not os.path.isdir(d):
            continue
        for ext in ("png", "jpg", "jpeg", "webp"):
            exact = os.path.join(d, f"{stem}.{ext}")
            if os.path.isfile(exact):
                candidates.append(exact)
            candidates.extend(glob.glob(os.path.join(d, f"{stem}_*.{ext}")))
    if not candidates:
        return None
    candidates.sort(key=lambda p: os.path.getmtime(p), reverse=True)
    return candidates[0]


def chroma_key_green(im_rgb: Image.Image, soft_thresh: int = 36, inner_thresh: int = 86) -> Image.Image:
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
        if g_score(r, g, b) > thresh and g > 85:
            visited[idx] = 1
            is_bg[idx] = 1
            q.append((x, y))

    for x in range(w):
        try_seed(x, 0, soft_thresh)
        try_seed(x, h - 1, soft_thresh)
    for y in range(h):
        try_seed(0, y, soft_thresh)
        try_seed(w - 1, y, soft_thresh)

    for y in range(h):
        row = y * w
        for x in range(w):
            if visited[row + x]:
                continue
            r, g, b, _ = px[x, y]
            if g > 170 and (g - max(r, b)) > inner_thresh and r < 130 and b < 130:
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
                    if g_score(r, g, b) > 25 and g > 72:
                        visited[nidx] = 1
                        is_bg[nidx] = 1
                        q.append((nx, ny))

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
                        alpha_factor = max(0.0, min(1.0, 1.0 - (gs - 4) / 38.0))
                        a = int(a * alpha_factor)
                    elif lvl == 3 and gs > 15:
                        alpha_factor = max(0.0, min(1.0, 1.0 - (gs - 15) / 46.0))
                        a = int(a * alpha_factor)
                    strength = 0.96 if lvl == 2 else (0.78 if lvl == 3 else 0.48)
                    target_g = max(r, b)
                    g = max(0, int(g - (g - target_g) * strength))
                    px[x, y] = (r, g, b, a)

    return im


def get_components(im: Image.Image, alpha_thresh: int = 18) -> list[list[tuple[int, int]]]:
    w, h = im.size
    px = im.load()
    seen = bytearray(w * h)
    comps: list[list[tuple[int, int]]] = []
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
            comps.append(comp)
    comps.sort(key=len, reverse=True)
    return comps


def filter_components(im: Image.Image, mode: str) -> tuple[Image.Image, tuple[int, int, int, int]]:
    """
    Returns (cleaned_image, main_body_bbox).
    mode == 'largest_only': removes all disconnected foreign objects (e.g. stray talisman in penguin frame 2).
    mode == 'keep_fx': keeps main body + nearby snow/sparkle particles, removes tiny JPEG specks (<10px).
    """
    w, h = im.size
    px = im.load()
    comps = get_components(im, 18)
    if not comps:
        return im, (0, 0, w, h)

    main = comps[0]
    xs = [p[0] for p in main]
    ys = [p[1] for p in main]
    main_bbox = (min(xs), min(ys), max(xs) + 1, max(ys) + 1)

    if mode == "largest_only":
        for comp in comps[1:]:
            for cx, cy in comp:
                px[cx, cy] = (0, 0, 0, 0)
    else:
        for comp in comps[1:]:
            if len(comp) < 8:
                for cx, cy in comp:
                    px[cx, cy] = (0, 0, 0, 0)

    return im, main_bbox


def slice_4x2_sheet(
    raw_path: str,
    out_subdir: str,
    target_h: int,
    foot_y: int,
    *,
    largest_only_frames: set[int],
    airborne_frames: set[int],
) -> list[str]:
    sheet = Image.open(raw_path).convert("RGB")
    sw, sh = sheet.size
    cw = sw // 4
    ch = sh // 2

    out_paths: list[str] = []
    dest_dir = os.path.join(OUT_DIR, out_subdir)
    os.makedirs(dest_dir, exist_ok=True)

    # First pass: key & measure grounded body heights for uniform scale
    keyed_cells: list[tuple[Image.Image, tuple[int, int, int, int]]] = []
    grounded_heights: list[int] = []
    for idx in range(8):
        r = idx // 4
        c = idx % 4
        cell = sheet.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch))
        keyed = chroma_key_green(cell)
        mode = "largest_only" if idx in largest_only_frames else "keep_fx"
        cleaned, bbox = filter_components(keyed, mode)
        keyed_cells.append((cleaned, bbox))
        bh = max(1, bbox[3] - bbox[1])
        if idx not in airborne_frames:
            grounded_heights.append(bh)

    ref_h = sorted(grounded_heights)[len(grounded_heights) // 2] if grounded_heights else 260
    canvas_size = 384

    for idx, (cleaned, bbox) in enumerate(keyed_cells):
        bx0, by0, bx1, by1 = bbox
        bh = max(1, by1 - by0)
        bw = max(1, bx1 - bx0)

        # For grounded poses, normalize precisely to target_h; for airborne poses, scale relative to ref_h
        # so tilting/curling doesn't stretch the character!
        if idx in airborne_frames:
            scale = target_h / float(ref_h)
            # Clamp if full content would exceed canvas bounds
            full_bbox = cleaned.getbbox() or bbox
            fw = max(1, full_bbox[2] - full_bbox[0])
            fh = max(1, full_bbox[3] - full_bbox[1])
            scale = min(scale, (canvas_size - 20) / float(max(fw, fh)))
        else:
            scale = target_h / float(bh)
            full_bbox = cleaned.getbbox() or bbox
            fw = max(1, full_bbox[2] - full_bbox[0])
            fh = max(1, full_bbox[3] - full_bbox[1])
            scale = min(scale, (canvas_size - 16) / float(fw), (foot_y - 6) / float(fh))

        nw = max(1, int(round(cleaned.width * scale)))
        nh = max(1, int(round(cleaned.height * scale)))
        resized = cleaned.resize((nw, nh), Image.Resampling.LANCZOS)

        # Anchor horizontally by main body center, vertically by main body feet (or center if airborne)
        body_cx = ((bx0 + bx1) * 0.5) * scale
        body_by = by1 * scale
        body_cy = ((by0 + by1) * 0.5) * scale

        ox = int(round(canvas_size * 0.5 - body_cx))
        if idx in airborne_frames:
            oy = int(round(canvas_size * 0.52 - body_cy))
        else:
            oy = int(round(foot_y - body_by))

        # Keep full content inside 384x384 cleanly
        full_resized = resized.getbbox()
        if full_resized:
            rx0, ry0, rx1, ry1 = full_resized
            if ox + rx0 < 4:
                ox = 4 - rx0
            if ox + rx1 > canvas_size - 4:
                ox = (canvas_size - 4) - rx1
            if oy + ry0 < 4:
                oy = 4 - ry0
            if oy + ry1 > canvas_size - 2:
                oy = (canvas_size - 2) - ry1

        canvas = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
        canvas.alpha_composite(resized, (ox, oy))

        out_p = os.path.join(dest_dir, f"{idx + 1:02d}.webp")
        canvas.save(out_p, "WEBP", quality=92, method=6)
        out_paths.append(out_p)

    return out_paths


def build_calibrated_cabin_backgrounds() -> dict[str, str]:
    """
    Produces pixel-locked cold unlit & warm lit cabin WebPs from `alps_cabin_unlit.jpg` and
    `alps_cabin_lit.jpg`. The cold version applies a genuine cool winter blue-grey lighting
    shift (preserving window stars & stone texture without a cheap flat orange overlay).
    """
    cabin_dir = os.path.join(OUT_DIR, "cabin")
    os.makedirs(cabin_dir, exist_ok=True)

    unlit_src = os.path.join(REPO_ROOT, "public", "assets", "alps", "alps_cabin_unlit.jpg")
    lit_src = os.path.join(REPO_ROOT, "public", "assets", "alps", "alps_cabin_lit.jpg")

    im_unlit = Image.open(unlit_src).convert("RGB")
    im_lit = Image.open(lit_src).convert("RGB")

    # Grade unlit cabin into chilly blue-grey moonlit winter tone while keeping snowy mountains crisp
    w, h = im_unlit.size
    cold = ImageEnhance.Color(im_unlit).enhance(0.62)
    cold = ImageEnhance.Brightness(cold).enhance(0.84)
    cpx = cold.load()
    for y in range(h):
        for x in range(w):
            r, g, b = cpx[x, y]
            # Subtle cool moonlight balance (shift warm wood toward slate-blue)
            nr = max(0, min(255, int(r * 0.78)))
            ng = max(0, min(255, int(g * 0.88 + 4)))
            nb = max(0, min(255, int(b * 1.12 + 14)))
            cpx[x, y] = (nr, ng, nb)

    cold_path = os.path.join(cabin_dir, "cabin_bg_cold.webp")
    warm_path = os.path.join(cabin_dir, "cabin_bg_warm.webp")
    cold.save(cold_path, "WEBP", quality=90, method=6)
    im_lit.save(warm_path, "WEBP", quality=90, method=6)

    result = {
        "cold": "./assets/v56a/cabin/cabin_bg_cold.webp",
        "warm": "./assets/v56a/cabin/cabin_bg_warm.webp",
    }

    # Optional generated cabin exterior door if user drops it in later
    ext_raw = find_raw_file("v56a_cabin_door_ext")
    if ext_raw:
        im_ext = Image.open(ext_raw).convert("RGB")
        ext_path = os.path.join(cabin_dir, "cabin_door_ext.webp")
        im_ext.save(ext_path, "WEBP", quality=90, method=6)
        result["door_ext"] = "./assets/v56a/cabin/cabin_door_ext.webp"

    return result


def build_painted_props() -> dict[str, str]:
    """
    If `v56a_cabin_props` exists, chroma-key & slice the 3x2 sheet.
    Otherwise, reuse existing V5.5 3D teacup + craft high-detail shaded 3D-style
    RGBA WebP props (plush tartan cushion, vintage leather spellbook, Nordic knit beanie,
    brass lantern) with soft volumetric shading and crisp silhouettes.
    """
    props_dir = os.path.join(OUT_DIR, "props")
    os.makedirs(props_dir, exist_ok=True)

    raw_props = find_raw_file("v56a_cabin_props")
    names = ["prop_cushion", "prop_teacup", "prop_book", "prop_beanie", "prop_lantern", "prop_poker"]
    out_map: dict[str, str] = {}

    if raw_props:
        sheet = Image.open(raw_props).convert("RGB")
        sw, sh = sheet.size
        cw, ch = sw // 3, sh // 2
        for idx, name in enumerate(names):
            r, c = idx // 3, idx % 3
            cell = sheet.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch))
            keyed = chroma_key_green(cell)
            cleaned, _ = filter_components(keyed, "largest_only")
            bbox = cleaned.getbbox()
            if bbox:
                cleaned = cleaned.crop(bbox)
            cleaned.thumbnail((320, 320), Image.Resampling.LANCZOS)
            p = os.path.join(props_dir, f"{name}.webp")
            cleaned.save(p, "WEBP", quality=92, method=6)
            out_map[name] = f"./assets/v56a/props/{name}.webp"
        return out_map

    # 1. Reuse existing 3D Pixar teacup from V5.5!
    v55_cup = os.path.join(REPO_ROOT, "public", "assets", "v55", "props", "prop_mulled_wine_cup.webp")
    if os.path.isfile(v55_cup):
        cup = Image.open(v55_cup).convert("RGBA")
        cup.thumbnail((240, 240), Image.Resampling.LANCZOS)
        cup.save(os.path.join(props_dir, "prop_teacup.webp"), "WEBP", quality=92, method=6)
        out_map["prop_teacup"] = "./assets/v56a/props/prop_teacup.webp"

    # 2. High-craft volumetric 3D-shaded plush crimson tartan cushion (280x160)
    cush = Image.new("RGBA", (280, 160), (0, 0, 0, 0))
    d = ImageDraw.Draw(cush)
    # Soft rim + shaded pillow body
    d.rounded_rectangle([14, 24, 266, 138], radius=54, fill=(138, 28, 36, 255), outline=(88, 16, 22, 255), width=4)
    d.rounded_rectangle([22, 30, 258, 126], radius=48, fill=(176, 42, 50, 255))
    # Subtle woven tartan stripes
    stripe = Image.new("RGBA", (280, 160), (0, 0, 0, 0))
    sd = ImageDraw.Draw(stripe)
    for sx in range(44, 245, 36):
        sd.rectangle([sx, 28, sx + 8, 132], fill=(246, 214, 152, 72))
        sd.rectangle([sx + 14, 28, sx + 18, 132], fill=(64, 14, 20, 88))
    for sy in (54, 96):
        sd.rectangle([22, sy, 258, sy + 7], fill=(246, 214, 152, 72))
        sd.rectangle([22, sy + 11, 258, sy + 15], fill=(64, 14, 20, 88))
    mask = Image.new("L", (280, 160), 0)
    ImageDraw.Draw(mask).rounded_rectangle([22, 30, 258, 126], radius=48, fill=255)
    cush.paste(stripe, (0, 0), mask)
    # Warm top specular highlight + gold piping + center tuft button
    hl = Image.new("RGBA", (280, 160), (0, 0, 0, 0))
    ImageDraw.Draw(hl).ellipse([44, 34, 236, 86], fill=(255, 224, 178, 66))
    hl = hl.filter(ImageFilter.GaussianBlur(10))
    cush.alpha_composite(hl)
    d = ImageDraw.Draw(cush)
    d.rounded_rectangle([18, 28, 262, 132], radius=50, outline=(236, 188, 96, 195), width=3)
    d.ellipse([128, 72, 152, 92], fill=(230, 178, 78, 255), outline=(120, 62, 18, 255), width=3)
    cush.save(os.path.join(props_dir, "prop_cushion.webp"), "WEBP", quality=92, method=6)
    out_map["prop_cushion"] = "./assets/v56a/props/prop_cushion.webp"

    # 3. Shaded vintage leather spell/story book (220x180)
    book = Image.new("RGBA", (220, 180), (0, 0, 0, 0))
    bd = ImageDraw.Draw(book)
    # Back cover
    bd.polygon([(26, 62), (168, 28), (198, 118), (54, 154)], fill=(78, 36, 20, 255), outline=(46, 20, 10, 255))
    # Cream page block
    bd.polygon([(38, 68), (168, 36), (190, 108), (60, 140)], fill=(248, 234, 198, 255), outline=(194, 168, 122, 255))
    # Front leather cover slightly open
    bd.polygon([(22, 48), (160, 16), (186, 100), (48, 132)], fill=(128, 52, 26, 255), outline=(66, 26, 12, 255))
    # Spine + gold embossed border & star motif
    bd.line([(24, 48), (48, 132)], fill=(224, 178, 86, 255), width=6)
    bd.polygon([(38, 52), (150, 26), (172, 94), (60, 120)], outline=(238, 194, 96, 220), width=3)
    bd.ellipse([90, 60, 118, 86], fill=(246, 204, 104, 230), outline=(168, 104, 28, 255), width=2)
    # Bookmark ribbon
    bd.polygon([(142, 116), (154, 112), (164, 156), (153, 146), (144, 158)], fill=(198, 38, 46, 255))
    book.save(os.path.join(props_dir, "prop_book.webp"), "WEBP", quality=92, method=6)
    out_map["prop_book"] = "./assets/v56a/props/prop_book.webp"

    # 4. Cozy Nordic knitted winter beanie hat (220x200)
    hat = Image.new("RGBA", (220, 200), (0, 0, 0, 0))
    hd = ImageDraw.Draw(hat)
    # Fluffy pom-pom
    hd.ellipse([86, 14, 134, 60], fill=(252, 244, 232, 255), outline=(212, 196, 174, 255), width=3)
    # Dome
    hd.chord([30, 44, 190, 188], start=180, end=360, fill=(184, 38, 46, 255), outline=(116, 22, 28, 255), width=4)
    # Nordic cream zigzag band
    pts = []
    for i in range(9):
        px_i = 36 + i * 18.5
        py_i = 104 if i % 2 == 0 else 86
        pts.append((px_i, py_i))
    hd.line(pts, fill=(252, 238, 208, 230), width=6)
    # Folded ribbed cuff
    hd.rounded_rectangle([22, 116, 198, 166], radius=22, fill=(244, 232, 212, 255), outline=(190, 170, 146, 255), width=4)
    for rx in range(38, 186, 14):
        hd.line([(rx, 122), (rx, 160)], fill=(208, 188, 164, 190), width=3)
    hat_hl = Image.new("RGBA", (220, 200), (0, 0, 0, 0))
    ImageDraw.Draw(hat_hl).ellipse([56, 52, 132, 98], fill=(255, 226, 190, 62))
    hat.alpha_composite(hat_hl.filter(ImageFilter.GaussianBlur(8)))
    hat.save(os.path.join(props_dir, "prop_beanie.webp"), "WEBP", quality=92, method=6)
    out_map["prop_beanie"] = "./assets/v56a/props/prop_beanie.webp"

    # 5. Warm brass alpine lantern (180x220)
    lan = Image.new("RGBA", (180, 220), (0, 0, 0, 0))
    ld = ImageDraw.Draw(lan)
    ld.arc([64, 12, 116, 58], 180, 360, fill=(176, 128, 52, 255), width=6)
    ld.polygon([(46, 62), (90, 34), (134, 62)], fill=(142, 98, 36, 255), outline=(88, 56, 18, 255))
    ld.rounded_rectangle([46, 62, 134, 168], radius=10, fill=(255, 222, 132, 215), outline=(146, 98, 36, 255), width=6)
    glow = Image.new("RGBA", (180, 220), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([58, 84, 122, 152], fill=(255, 246, 200, 220))
    lan.alpha_composite(glow.filter(ImageFilter.GaussianBlur(10)))
    ld = ImageDraw.Draw(lan)
    ld.line([(90, 62), (90, 168)], fill=(132, 88, 32, 220), width=4)
    ld.rounded_rectangle([38, 164, 142, 192], radius=8, fill=(132, 88, 32, 255), outline=(78, 48, 14, 255), width=4)
    lan.save(os.path.join(props_dir, "prop_lantern.webp"), "WEBP", quality=92, method=6)
    out_map["prop_lantern"] = "./assets/v56a/props/prop_lantern.webp"

    return out_map


def make_contact_sheet(paths: list[str], out_path: str, cols: int = 4) -> None:
    if not paths:
        return
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    cell = 220
    rows = math.ceil(len(paths) / cols)
    board = Image.new("RGBA", (cols * cell, rows * cell), (32, 42, 58, 255))
    draw = ImageDraw.Draw(board)
    for i, p in enumerate(paths):
        im = Image.open(p).convert("RGBA")
        im.thumbnail((cell - 16, cell - 28), Image.Resampling.LANCZOS)
        r, c = i // cols, i % cols
        ox = c * cell + (cell - im.width) // 2
        oy = r * cell + (cell - 20 - im.height) // 2
        # Checkerboard subtle tile
        draw.rectangle([c * cell + 2, r * cell + 2, (c + 1) * cell - 2, (r + 1) * cell - 2], outline=(90, 110, 140, 180))
        board.alpha_composite(im, (ox, oy))
        draw.text((c * cell + 8, (r + 1) * cell - 18), os.path.basename(p), fill=(255, 228, 158, 255))
    board.convert("RGB").save(out_path, "PNG")


def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(QA_DIR, exist_ok=True)
    manifest: dict[str, object] = {"version": "v5.6a", "sheets": {}, "cabin": {}, "props": {}}

    sheet_specs = [
        ("v56a_penguin_cabin", "penguin_cabin", 292, 368, {1}, {3, 4, 5}),
        ("v56a_rabbit_cabin", "rabbit_cabin", 328, 368, set(), set()),
        ("v56a_piggy_cabin", "piggy_cabin", 238, 366, set(), {5}),
    ]

    for stem, sub, th, fy, lo_set, air_set in sheet_specs:
        raw = find_raw_file(stem)
        if not raw:
            print(f"[WARN] Missing raw sheet: {stem}")
            continue
        outs = slice_4x2_sheet(
            raw,
            sub,
            th,
            fy,
            largest_only_frames=lo_set,
            airborne_frames=air_set,
        )
        manifest["sheets"][sub] = [f"./assets/v56a/{sub}/{os.path.basename(p)}" for p in outs]
        make_contact_sheet(outs, os.path.join(QA_DIR, f"qa_{sub}.png"), cols=4)
        print(f"[OK] Processed {stem} -> {len(outs)} frames in public/assets/v56a/{sub}/")

    manifest["cabin"] = build_calibrated_cabin_backgrounds()
    manifest["props"] = build_painted_props()

    prop_paths = [os.path.join(OUT_DIR, "props", f) for f in sorted(os.listdir(os.path.join(OUT_DIR, "props")))]
    make_contact_sheet(prop_paths, os.path.join(QA_DIR, "qa_props.png"), cols=3)

    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
    print(f"[DONE] Manifest written to {MANIFEST_PATH}")


if __name__ == "__main__":
    main()
