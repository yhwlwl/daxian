from PIL import Image, ImageDraw, ImageFont
import os

ART_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/6a381b72-ea8b-4cc4-8d59-482987f1748d"
OUT_DIR = "/home/antigravity/daxian-live/tools/debug"
os.makedirs(OUT_DIR, exist_ok=True)

def make_grid(src, name, step=50):
    im = Image.open(src).convert("RGB")
    draw = ImageDraw.Draw(im)
    w, h = im.size
    for x in range(0, w, step):
        col = (0, 255, 255) if x % 100 == 0 else (180, 255, 255)
        draw.line([(x, 0), (x, h)], fill=col, width=1)
        if x % 100 == 0:
            draw.text((x + 3, 5), str(x), fill=(255, 255, 0))
            draw.text((x + 3, h - 20), str(x), fill=(255, 255, 0))
    for y in range(0, h, step):
        col = (0, 255, 255) if y % 100 == 0 else (180, 255, 255)
        draw.line([(0, y), (w, y)], fill=col, width=1)
        if y % 100 == 0:
            draw.text((5, y + 3), str(y), fill=(255, 255, 0))
            draw.text((w - 40, y + 3), str(y), fill=(255, 255, 0))
    out = os.path.join(OUT_DIR, f"grid_{name}.jpg")
    im.save(out, quality=85)
    print("Saved", out)

make_grid(f"{ART_DIR}/daxian_idle_1796053874486.jpg", "idle", 50)
make_grid(f"{ART_DIR}/daxian_shock_1796053835540.jpg", "shock", 50)
make_grid(f"{ART_DIR}/studio_bg_1796053815904.jpg", "studio", 50)
make_grid("/home/antigravity/reference_kit/01_原版宣传海报_隐私遮盖.jpg", "poster", 100)
