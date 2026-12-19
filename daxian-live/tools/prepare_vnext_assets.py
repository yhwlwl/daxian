#!/usr/bin/env python3
"""
Reproducible VNext studio art upgrade pipeline.
Uses existing high-resolution 3D Pixar assets in public/assets/ to eliminate
jagged legacy cutouts and produce clean layered sprites:
  - prop_piggy_red.png (from v54/pig_run/01.webp, matching ref_piggy.png)
  - prop_piggy_lemon.png (from swiss/sg_fig_lemon_piggy.png)
  - prop_rocket_3d.png (from fx/orn_rocket.png with hanging ring removed)
  - callers/bicker_roommate_cam.jpg (spoiler-free upper portrait from bicker_reveal_roommate.jpg)
  - studio_tree_cutout.png & studio_bg_notree.png (real 3D separable tree for rocket-tilt physics)
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
import math

ASSETS = Path(__file__).resolve().parent.parent / "public" / "assets"


def trim_alpha(im: Image.Image, pad: int = 8) -> Image.Image:
    im = im.convert("RGBA")
    bbox = im.getbbox()
    if not bbox:
        return im
    x0 = max(0, bbox[0] - pad)
    y0 = max(0, bbox[1] - pad)
    x1 = min(im.width, bbox[2] + pad)
    y1 = min(im.height, bbox[3] + pad)
    return im.crop((x0, y0, x1, y1))


def upgrade_piggies():
    # Red Piggy: crisp plush 3D piggy matching ref_piggy.png and v54 animation frames
    red_src = Image.open(ASSETS / "v54" / "pig_run" / "01.webp").convert("RGBA")
    red_trim = trim_alpha(red_src, pad=6)
    red_trim.thumbnail((320, 320), Image.Resampling.LANCZOS)
    red_trim.save(ASSETS / "prop_piggy_red.png", optimize=True)

    # Lemon Piggy: crisp 3D lemon-textured piggy with green leaf (replaces crude yellow hue-shift)
    lemon_src = Image.open(ASSETS / "swiss" / "sg_fig_lemon_piggy.png").convert("RGBA")
    lemon_trim = trim_alpha(lemon_src, pad=6)
    lemon_trim.thumbnail((320, 320), Image.Resampling.LANCZOS)
    lemon_trim.save(ASSETS / "prop_piggy_lemon.png", optimize=True)
    print(f"Upgraded piggies: red={red_trim.size}, lemon={lemon_trim.size}")


def build_rocket_3d():
    src = Image.open(ASSETS / "fx" / "orn_rocket.png").convert("RGBA")
    # Remove top ornament hanging loop (top ~36px) cleanly while preserving the golden nose cone tip
    w, h = src.size
    px = src.load()
    # Find the narrow neck where the ring meets the nose cone (around y=28..38)
    for y in range(0, 35):
        for x in range(w):
            r, g, b, a = px[x, y]
            # Keep nose tip only below y=30 near center, clear ring above
            if y < 31:
                px[x, y] = (0, 0, 0, 0)
            else:
                # Smooth fade out of ring collar outside nose cone contour
                dx = abs(x - w * 0.5)
                if dx > (y - 29) * 3.2:
                    px[x, y] = (0, 0, 0, 0)
    rocket = trim_alpha(src, pad=6)
    rocket.save(ASSETS / "prop_rocket_3d.png", optimize=True)
    print(f"Built prop_rocket_3d.png: {rocket.size}")


def build_roommate_cam():
    # Upper 56% of bicker_reveal_roommate.jpg shows roommate nervously scratching head with ZERO orange peels!
    src = Image.open(ASSETS / "callers" / "bicker_reveal_roommate.jpg").convert("RGB")
    w, h = src.size  # 720x960
    # Crop centered upper region preserving 3:4 aspect ratio (y: 0..568 -> height 568, width 426 centered around x=405)
    crop_h = 568
    crop_w = int(crop_h * 0.75)  # 426
    cx = int(w * 0.54)
    x0 = max(0, min(w - crop_w, cx - crop_w // 2))
    cropped = src.crop((x0, 0, x0 + crop_w, crop_h)).resize((720, 960), Image.Resampling.LANCZOS)
    cropped.save(ASSETS / "callers" / "bicker_roommate_cam.jpg", quality=88, optimize=True)
    print(f"Built callers/bicker_roommate_cam.jpg: {cropped.size}")


def build_separable_tree():
    """
    Extract the photorealistic 3D Christmas tree on the right of studio_bg_cutout.png
    into studio_tree_cutout.png (same 768x1376 stage space for pixel-exact alignment),
    and create studio_bg_notree.png with cloned warm wooden bookcase texture behind it.
    """
    from collections import deque

    bg = Image.open(ASSETS / "studio_bg_cutout.png").convert("RGBA")
    w, h = bg.size  # 768x1376
    px = bg.load()

    # Conical tree polygon (star tip at x=742,y=350; body down to y=918; gracefully tucked behind chair at bottom-left)
    mask = Image.new("L", (w, h), 0)
    mpx = mask.load()
    apex_x = 742.0
    for y in range(348, 922):
        if y < 414:
            left_lim = 700
        else:
            t = (y - 414) / (922 - 414)
            # Follow the real silhouette of the tree in studio_bg_cutout.png
            left_lim = int(apex_x - (44.0 + t * 172.0))
            if y > 670:
                # Smoothly follow the chair backrest/armrest curve on the left (x around 615..632)
                left_lim = max(left_lim, int(608 + (y - 670) * 0.08))
        left_lim = max(555, left_lim)
        for x in range(left_lim, w):
            r, g, b, a = px[x, y]
            if a < 10:
                continue
            # Always keep star topper pixels
            if y < 418 and x >= 702:
                if r > 110 and g > 78:
                    mpx[x, y] = 255
                continue
            # Inside core cone: keep all pixels belonging to the tree (pine, gold ornaments, red ornaments, warm fairy lights)
            dist_from_left = x - left_lim
            is_pine_or_orn = (
                g >= r * 0.72
                or (r > 185 and g > 130)
                or (r > 125 and g < 75 and b < 55)
                or dist_from_left > 24
            )
            if is_pine_or_orn:
                mpx[x, y] = 255

    # Morphological close to fill tiny dark pine gaps, then keep ONLY the largest connected component (kills stray dots!)
    mask = mask.filter(ImageFilter.MaxFilter(5))
    mask = mask.filter(ImageFilter.MinFilter(3))
    mpx = mask.load()

    visited = bytearray(w * h)
    best_comp = []
    for sy in range(348, 922):
        for sx in range(550, w):
            idx = sy * w + sx
            if visited[idx] or mpx[sx, sy] < 128:
                continue
            q = deque([(sx, sy)])
            visited[idx] = 1
            comp = []
            while q:
                cx, cy = q.popleft()
                comp.append((cx, cy))
                for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                    if 550 <= nx < w and 345 <= ny < 925:
                        ni = ny * w + nx
                        if not visited[ni] and mpx[nx, ny] >= 128:
                            visited[ni] = 1
                            q.append((nx, ny))
            if len(comp) > len(best_comp):
                best_comp = comp

    clean_mask = Image.new("L", (w, h), 0)
    cmpx = clean_mask.load()
    for cx, cy in best_comp:
        cmpx[cx, cy] = 255
    clean_mask = clean_mask.filter(ImageFilter.GaussianBlur(1.2))

    # Build transparent tree layer
    tree = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    tree.paste(bg, (0, 0), clean_mask)
    tree.save(ASSETS / "studio_tree_cutout.png", optimize=True)

    # Build studio_bg_notree.png by cloning pure dark mahogany bookcase pixels (y=340..640, above the chair!)
    notree = bg.copy()
    patch = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    upper_strip = bg.crop((535, 340, 622, 640))  # pure shelves + books, zero chair!
    upper_mirror = upper_strip.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    lower_strip = bg.crop((540, 445, 622, 640)).resize((87, 290), Image.Resampling.LANCZOS)
    lower_mirror = lower_strip.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    for idx, tx in enumerate(range(535, w, 87)):
        patch.paste(upper_strip if idx % 2 == 0 else upper_mirror, (tx, 340))
        patch.paste(lower_strip if idx % 2 == 1 else lower_mirror, (tx, 636))
    # Soft warm shadow glaze over the cloned bookshelf interior so it recedes naturally behind the tree
    glaze = Image.new("RGBA", (w, h), (24, 11, 6, 130))
    patch = Image.alpha_composite(patch, glaze).filter(ImageFilter.GaussianBlur(1.8))

    inpaint_mask = clean_mask.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(3.0))
    notree.paste(patch, (0, 0), inpaint_mask)
    notree.save(ASSETS / "studio_bg_notree.png", optimize=True)
    print(f"Built clean studio_tree_cutout.png ({len(best_comp)} px) & studio_bg_notree.png")


if __name__ == "__main__":
    upgrade_piggies()
    build_rocket_3d()
    build_roommate_cam()
    build_separable_tree()
