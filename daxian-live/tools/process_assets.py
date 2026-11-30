import os
import math
from collections import deque
from PIL import Image, ImageDraw, ImageFilter

ART_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/6a381b72-ea8b-4cc4-8d59-482987f1748d"
OUT_DIR = "/home/antigravity/daxian-live/public/assets"
DBG_DIR = "/home/antigravity/daxian-live/tools/debug"
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(DBG_DIR, exist_ok=True)

def chroma_key_magenta(im_rgb):
    """Flood-fill + interior-hole magenta chroma key with soft anti-aliased border + despill."""
    im = im_rgb.convert("RGBA")
    w, h = im.size
    px = im.load()

    def mag_score(r, g, b):
        rb_min = min(r, b)
        diff = rb_min - g
        rb_gap = abs(r - b)
        return diff - 0.65 * rb_gap

    visited = [[False] * w for _ in range(h)]
    is_bg = [[False] * w for _ in range(h)]
    q = deque()

    def seed(x, y):
        if 0 <= x < w and 0 <= y < h and not visited[y][x]:
            r, g, b, _ = px[x, y]
            if mag_score(r, g, b) > 38:
                visited[y][x] = True
                is_bg[y][x] = True
                q.append((x, y))

    # Seed all edges
    for x in range(w):
        seed(x, 0)
        seed(x, h - 1)
    for y in range(h):
        seed(0, y)
        seed(w - 1, y)

    # Also seed ANY strong neon magenta anywhere in the image (catches enclosed holes inside glasses lenses & armpits!)
    # Daxian's pink tongue/inner ears have R >> B (rb_gap > 50, G > 70), whereas neon magenta has R~255, B~255, G~0 (mag_score > 110)
    for y in range(h):
        for x in range(w):
            r, g, b, _ = px[x, y]
            if mag_score(r, g, b) > 95 and b > 140 and g < 110:
                seed(x, y)

    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                r, g, b, _ = px[nx, ny]
                # Allow flood-filling lower magenta inside enclosed holes too
                if mag_score(r, g, b) > 30 and b > 90:
                    visited[ny][nx] = True
                    is_bg[ny][nx] = True
                    q.append((nx, ny))

    near_bg = [[0] * w for _ in range(h)]
    for y in range(h):
        for x in range(w):
            if is_bg[y][x]:
                px[x, y] = (0, 0, 0, 0)
                near_bg[y][x] = 1

    for radius in range(1, 6):
        to_mark = []
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                if near_bg[y][x] == 0:
                    if (near_bg[y-1][x] == radius or near_bg[y+1][x] == radius or
                        near_bg[y][x-1] == radius or near_bg[y][x+1] == radius):
                        to_mark.append((x, y))
        for x, y in to_mark:
            near_bg[y][x] = radius + 1

    for y in range(h):
        for x in range(w):
            lvl = near_bg[y][x]
            if lvl >= 2:
                r, g, b, a = px[x, y]
                ms = mag_score(r, g, b)
                if ms > 6:
                    if lvl == 2:
                        alpha_factor = max(0.0, min(1.0, 1.0 - (ms - 6) / 48.0))
                        a = int(a * alpha_factor)
                    elif lvl == 3 and ms > 18:
                        alpha_factor = max(0.0, min(1.0, 1.0 - (ms - 18) / 55.0))
                        a = int(a * alpha_factor)
                    spill = max(0, min(r, b) - g)
                    despill_strength = 0.96 if lvl == 2 else (0.78 if lvl == 3 else 0.45)
                    r = max(0, int(r - spill * despill_strength * 0.72))
                    b = max(0, int(b - spill * despill_strength * 0.98))
                    g = min(255, int(g + spill * despill_strength * 0.16))
                    px[x, y] = (r, g, b, a)

    return im

def inpaint_iris(im_rgba, cx, cy, rx, ry):
    w, h = im_rgba.size
    px = im_rgba.load()
    samples = []
    for deg in range(0, 360, 4):
        rad = math.radians(deg)
        sx = int(cx + math.cos(rad) * (rx + 7))
        sy = int(cy + math.sin(rad) * (ry + 7))
        if 0 <= sx < w and 0 <= sy < h:
            r, g, b, a = px[sx, sy]
            if a > 200 and r > 185 and g > 175 and b > 165 and (b - r) < 15:
                samples.append((sx, sy, r, g, b))
    if not samples:
        return
    pad = 4
    for y in range(max(0, cy - ry - pad), min(h, cy + ry + pad + 1)):
        for x in range(max(0, cx - rx - pad), min(w, cx + rx + pad + 1)):
            dx = (x - cx) / float(rx)
            dy = (y - cy) / float(ry)
            dist = math.sqrt(dx * dx + dy * dy)
            if dist <= 1.18:
                r0, g0, b0, a0 = px[x, y]
                if a0 < 10:
                    continue
                wr = wg = wb = wt = 0.0
                for sx, sy, sr, sg, sb in samples:
                    d2 = (x - sx) ** 2 + (y - sy) ** 2 + 16.0
                    inv = 1.0 / d2
                    wr += sr * inv
                    wg += sg * inv
                    wb += sb * inv
                    wt += inv
                nr, ng, nb = wr / wt, wg / wt, wb / wt
                blend = 1.0 if dist <= 0.88 else max(0.0, min(1.0, (1.18 - dist) / 0.30))
                px[x, y] = (
                    int(r0 * (1 - blend) + nr * blend),
                    int(g0 * (1 - blend) + ng * blend),
                    int(b0 * (1 - blend) + nb * blend),
                    a0,
                )

def extract_mask_part(src_rgba, mask_fn):
    w, h = src_rgba.size
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    spx = src_rgba.load()
    opx = out.load()
    for y in range(h):
        for x in range(w):
            m = mask_fn(x, y)
            if m > 0:
                r, g, b, a = spx[x, y]
                na = int(a * min(1.0, m))
                if na > 0:
                    opx[x, y] = (r, g, b, na)
    return out

def process_daxian():
    idle_raw = Image.open(f"{ART_DIR}/daxian_idle_1796053874486.jpg")
    shock_raw = Image.open(f"{ART_DIR}/daxian_shock_1796053835540.jpg")

    idle = chroma_key_magenta(idle_raw)
    shock = chroma_key_magenta(shock_raw)

    idle_clean = idle.copy()
    inpaint_iris(idle_clean, 296, 509, 32, 36)
    inpaint_iris(idle_clean, 623, 534, 32, 36)

    shock_clean = shock.copy()
    inpaint_iris(shock_clean, 296, 509, 32, 36)
    inpaint_iris(shock_clean, 622, 535, 32, 36)

    shock_clean.save(f"{OUT_DIR}/daxian_shock.png", optimize=True)
    idle_clean.save(f"{OUT_DIR}/daxian_idle_full.png", optimize=True)

    spx = idle_clean.load()

    def is_hat_pixel(x, y):
        if not (330 <= x <= 586 and 234 <= y <= 414):
            return False
        t = max(0.0, min(1.0, (y - 238.0) / 170.0))
        x_left = 356 - t * 24
        x_right = 558 + t * 24
        if not (x_left <= x <= x_right):
            return False
        r, g, b, a = spx[x, y]
        if a < 10:
            return False
        if y < 245 and r > 200 and g > 190 and b > 180:
            return False
        brim_y = 394 + 13 * math.sin(math.pi * (x - 332) / 250.0) if y > 385 else 415
        if y > brim_y and r > 175 and g > 165 and b > 155:
            return False
        return True

    hat_img = extract_mask_part(idle_clean, lambda x, y: 1.0 if is_hat_pixel(x, y) else 0.0)
    hat_img.save(f"{OUT_DIR}/daxian_hat.png", optimize=True)

    # Left & Right Ears — slightly extended down to y=420 so they tuck cleanly behind forehead/hat when rotating!
    def left_ear_mask(x, y):
        if x > 410 or y > 420 or is_hat_pixel(x, y):
            return 0.0
        # Keep away from glasses frame (starts y=406)
        if y > 404 and x < 310:
            return 0.0
        if y > 392:
            return max(0.0, (420 - y) / 28.0)
        return 1.0

    def right_ear_mask(x, y):
        if x < 500 or y > 425 or is_hat_pixel(x, y):
            return 0.0
        if y > 408 and x > 600:
            return 0.0
        if y > 395:
            return max(0.0, (425 - y) / 30.0)
        return 1.0

    ear_l = extract_mask_part(idle_clean, left_ear_mask)
    ear_r = extract_mask_part(idle_clean, right_ear_mask)
    ear_l.save(f"{OUT_DIR}/daxian_ear_l.png", optimize=True)
    ear_r.save(f"{OUT_DIR}/daxian_ear_r.png", optimize=True)

    def neck_y(x):
        dx = (x - 455.0) / 155.0
        return 855.0 - 45.0 * (dx * dx)

    def head_mask(x, y):
        # Smooth forehead dome curve under the hat so zero ear nubs protrude!
        # Center of dome at x=458, y=394; drops down to y=420 at x=280 and x=630
        dome_y = 392 + 0.00085 * ((x - 458.0) ** 2)
        if y < dome_y:
            return 0.0
        if is_hat_pixel(x, y):
            return 0.0
        ny = neck_y(x)
        if y > ny + 12:
            return 0.0
        if y > ny - 10:
            return max(0.0, (ny + 12 - y) / 22.0)
        return 1.0

    head_img = extract_mask_part(idle_clean, head_mask)
    head_img.save(f"{OUT_DIR}/daxian_head.png", optimize=True)

    def left_arm_line(y):
        t = max(0.0, min(1.0, (y - 840.0) / 360.0))
        return 275.0 - t * 60.0

    def right_arm_line(y):
        t = max(0.0, min(1.0, (y - 840.0) / 360.0))
        return 625.0 + t * 60.0

    def torso_mask(x, y):
        ny = neck_y(x)
        if y < ny - 18:
            return 0.0
        if x < left_arm_line(y) - 18 or x > right_arm_line(y) + 18:
            return 0.0
        m = 1.0
        if y < ny + 4:
            m = min(m, max(0.0, (y - (ny - 18)) / 22.0))
        if x < left_arm_line(y) + 8:
            m = min(m, max(0.0, (x - (left_arm_line(y) - 18)) / 26.0))
        if x > right_arm_line(y) - 8:
            m = min(m, max(0.0, (right_arm_line(y) + 18 - x) / 26.0))
        return m

    torso_img = extract_mask_part(idle_clean, torso_mask)
    torso_img.save(f"{OUT_DIR}/daxian_torso.png", optimize=True)

    def left_arm_mask(x, y):
        if y < 835:
            return 0.0
        lx = left_arm_line(y)
        if x > lx + 26:
            return 0.0
        if x > lx - 6:
            return max(0.0, (lx + 26 - x) / 32.0)
        return 1.0

    def right_arm_mask(x, y):
        if y < 835:
            return 0.0
        rx = right_arm_line(y)
        if x < rx - 26:
            return 0.0
        if x < rx + 6:
            return max(0.0, (x - (rx - 26)) / 32.0)
        return 1.0

    arm_l = extract_mask_part(idle_clean, left_arm_mask)
    arm_r = extract_mask_part(idle_clean, right_arm_mask)
    arm_l.save(f"{OUT_DIR}/daxian_arm_l.png", optimize=True)
    arm_r.save(f"{OUT_DIR}/daxian_arm_r.png", optimize=True)

    def tongue_mask(x, y):
        if not (425 <= x <= 558 and 724 <= y <= 846):
            return 0.0
        r, g, b, a = spx[x, y]
        if a < 10:
            return 0.0
        pinkness = min(r - g, r - b)
        if r > 100 and pinkness > 32:
            return min(1.0, (pinkness - 25) / 25.0)
        return 0.0

    tongue_img = extract_mask_part(idle_clean, tongue_mask)
    tongue_img.save(f"{OUT_DIR}/daxian_tongue.png", optimize=True)

def process_poster_piggy():
    """Surgically isolate ONLY the 3D pink piggy + gold ingot from poster with zero speech-bubble remnants!"""
    poster = Image.open("/home/antigravity/reference_kit/02_角色参考/01_原版宣传海报_隐私遮盖.jpg").convert("RGBA")
    # Crop tightly around piggy (x=68..355, y=1242..1448 -> 287x206)
    pig = poster.crop((68, 1242, 355, 1448))
    w, h = pig.size

    # Build a crisp polygon + organic silhouette mask strictly enclosing piggy ears, head, body, paws, and gold ingot!
    # Relative to (68, 1242):
    # Left ear tip ~(18, 56), top head ~(138, 22), right ear tip ~(215, 22), right cheek ~(228, 108),
    # gold ingot right tip ~(274, 134), right paw ~(280, 188), bottom ~(275, 205), bottom left ~(14, 205), left shoulder ~(20, 145)
    mask = Image.new("L", (w, h), 0)
    mdraw = ImageDraw.Draw(mask)
    poly = [
        (16, 206), (12, 165), (34, 132), (38, 108),
        (14, 72), (16, 48), (44, 46), (68, 52),
        (96, 30), (140, 22), (175, 26),
        (194, 14), (218, 18), (222, 46), (220, 62),
        (236, 94), (235, 124), (262, 122), (278, 136),
        (278, 166), (284, 188), (272, 206)
    ]
    mdraw.polygon(poly, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(2.0))

    # Refine background pixels outside piggy body using luminance inside polygon
    ppx = pig.load()
    mpx = mask.load()
    for y in range(h):
        for x in range(w):
            r, g, b, _ = ppx[x, y]
            ma = mpx[x, y]
            lum = 0.299 * r + 0.587 * g + 0.114 * b
            # Clear dark background near top/edges outside sunglasses
            in_glasses = (75 <= x <= 232 and 62 <= y <= 135)
            in_mouth = (118 <= x <= 178 and 112 <= y <= 156)
            if ma > 0 and not in_glasses and not in_mouth and y < 125 and lum < 56:
                ma = int(ma * max(0.0, (lum - 30) / 26.0))
            ppx[x, y] = (r, g, b, ma)

    pig.save(f"{OUT_DIR}/prop_piggy_red.png", optimize=True)

    # Create vibrant Lemon Piggy (shift ONLY pink pig skin, preserving dark glasses & golden ingot!)
    lemon = pig.copy()
    lpx = lemon.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = lpx[x, y]
            if a > 10:
                # Exclude gold ingot region (bottom-right x>125, y>118 where color is metallic yellow-gold)
                in_ingot = (x > 128 and y > 122 and (r - b) > 55 and g > 75 and g > b + 35)
                if not in_ingot and r > 90 and r > g + 8 and r > b + 15:
                    nr = min(255, int(r * 1.05))
                    ng = min(255, int(r * 0.96))
                    nb = max(0, int(b * 0.32))
                    lpx[x, y] = (nr, ng, nb, a)
    lemon.save(f"{OUT_DIR}/prop_piggy_lemon.png", optimize=True)

def make_debug_preview():
    files = [
        "daxian_idle_full.png", "daxian_shock.png", "daxian_head.png",
        "daxian_hat.png", "daxian_ear_l.png", "daxian_ear_r.png",
        "daxian_torso.png", "daxian_arm_l.png", "daxian_arm_r.png",
        "daxian_tongue.png", "prop_piggy_red.png", "prop_piggy_lemon.png"
    ]
    sheet = Image.new("RGB", (1200, 900), (24, 34, 46))
    draw = ImageDraw.Draw(sheet)
    for y in range(0, 900, 20):
        for x in range(0, 1200, 20):
            if ((x // 20) + (y // 20)) % 2 == 0:
                draw.rectangle([x, y, x + 19, y + 19], fill=(32, 44, 58))
    cols = 4
    cw, ch = 300, 300
    for idx, fn in enumerate(files):
        im = Image.open(f"{OUT_DIR}/{fn}").convert("RGBA")
        im.thumbnail((cw - 20, ch - 30))
        cx = (idx % cols) * cw + (cw - im.width) // 2
        cy = (idx // cols) * ch + (ch - im.height) // 2
        sheet.paste(im, (cx, cy), im)
        draw.text(((idx % cols) * cw + 8, (idx // cols) * ch + 6), fn, fill=(255, 230, 120))
    sheet.save(f"{DBG_DIR}/parts_preview_v2.jpg", quality=88)

if __name__ == "__main__":
    process_daxian()
    process_poster_piggy()
    make_debug_preview()
    print("All refined assets ready!")
