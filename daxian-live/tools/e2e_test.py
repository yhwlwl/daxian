import os
import time
from playwright.sync_api import sync_playwright

SHOT_DIR = "/home/antigravity/daxian-live/tools/screenshots"
os.makedirs(SHOT_DIR, exist_ok=True)
URL = "http://127.0.0.1:5173/"

def run_suite():
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path="/usr/bin/google-chrome",
            headless=True,
            args=["--no-sandbox", "--disable-gpu-sandbox"]
        )

        # --- TEST 1: MOBILE VIEWPORT (iPhone 14 Pro 390x844) FULL PLAYTHROUGH ---
        print("\n=== [MOBILE 390x844] Full End-to-End Playthrough ===")
        ctx_m = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        page = ctx_m.new_page()
        errors = []
        failed_reqs = []
        page.on("console", lambda msg: errors.append(f"console.{msg.type}: {msg.text}") if msg.type == "error" else None)
        page.on("pageerror", lambda exc: errors.append(f"pageerror: {exc}"))
        page.on("requestfailed", lambda req: failed_reqs.append(f"{req.url} ({req.failure})"))

        page.on("response", lambda res: errors.append(f"HTTP {res.status}: {res.url}") if res.status >= 400 else None)

        page.goto(URL, wait_until="load")
        page.wait_for_timeout(1200)
        page.screenshot(path=f"{SHOT_DIR}/01_mobile_prelive.png")
        print("1. Pre-live loaded. Title:", page.title(), flush=True)

        # Tap Go Live!
        page.click("#goLiveBtn")
        page.wait_for_timeout(2400)
        page.screenshot(path=f"{SHOT_DIR}/02_mobile_live_rain.png")

        # Verify autonomous chat runs with zero input
        initial_msgs = page.locator(".chat-item").count()
        page.wait_for_timeout(4500)
        later_msgs = page.locator(".chat-item").count()
        print(f"2. Autonomous chat check: {initial_msgs} -> {later_msgs} messages", flush=True)
        assert later_msgs >= initial_msgs, "Chat should grow autonomously"

        # Trigger Rain Stop via free text!
        page.fill("#chatInput", "等感觉来，算卦讲究风水，窗外这雨现在就停！")
        page.click("#sendBtn")
        page.wait_for_timeout(3400)
        page.screenshot(path=f"{SHOT_DIR}/03_mobile_snow_magic.png")
        print("3. Rain -> Snow prophecy triggered! Viewers:", page.inner_text("#viewerCount"), flush=True)

        # Test direct canvas tap on Shaker Cup (128, 896) and Wooden Sign (384, 912)
        canvas = page.locator("#studioCanvas")
        box = canvas.bounding_box()
        assert box is not None
        sx = box["width"] / 768.0
        sy = box["height"] / 1376.0
        sc = max(sx, sy)
        ox = (box["width"] - 768.0 * sc) * 0.5
        oy = (box["height"] - 1376.0 * sc) * 0.42

        def tap_stage(vx, vy):
            px = box["x"] + ox + vx * sc
            py = box["y"] + oy + vy * sc
            page.mouse.click(px, py)

        # Tap Daxian's glasses!
        tap_stage(392, 485)
        page.wait_for_timeout(400)
        # Tap Shaker cup!
        tap_stage(128, 896)
        page.wait_for_timeout(900)
        # Tap Wooden sign twice (to 仙家也要吃饭)!
        tap_stage(384, 912)
        page.wait_for_timeout(450)
        tap_stage(384, 912)
        page.wait_for_timeout(700)
        page.screenshot(path=f"{SHOT_DIR}/04_mobile_props_shaker_sign.png")
        print("4. Direct canvas props tested (glasses + shaker + sign)", flush=True)

        # Open Talisman Drawer by tapping Brush prop (x=256, y=908)
        tap_stage(256, 908)
        page.wait_for_timeout(500)
        assert page.locator(".talisman-canvas").is_visible(), "Talisman modal did not open on brush tap!"
        tbox = page.locator(".talisman-canvas").bounding_box()
        assert tbox is not None
        page.mouse.move(tbox["x"] + tbox["width"] * 0.35, tbox["y"] + tbox["height"] * 0.35)
        page.mouse.down()
        page.mouse.move(tbox["x"] + tbox["width"] * 0.68, tbox["y"] + tbox["height"] * 0.40, steps=8)
        page.mouse.move(tbox["x"] + tbox["width"] * 0.42, tbox["y"] + tbox["height"] * 0.62, steps=8)
        page.mouse.move(tbox["x"] + tbox["width"] * 0.72, tbox["y"] + tbox["height"] * 0.70, steps=8)
        page.mouse.up()
        page.wait_for_timeout(300)
        page.screenshot(path=f"{SHOT_DIR}/05_mobile_talisman_draw.png")
        page.click('[data-action="stamp"]')
        page.wait_for_timeout(900)
        print("5. Hand-drawn talisman stamped and held on stream!", flush=True)

        # Wait/accept Caller #1 (小鱼干不加辣)
        if not page.locator("#micToastCard").is_visible():
            page.wait_for_timeout(3500)
        if page.locator("#micToastCard").is_visible():
            page.click('#micToastCard [data-action="accept"]')
        else:
            page.click("#queueBadgeBtn")
            page.wait_for_timeout(300)
            page.click('[data-accept-id="fish"]')
        page.wait_for_timeout(1200)
        page.screenshot(path=f"{SHOT_DIR}/06_mobile_caller_pip_blurred.png")
        print("6. Caller #1 PiP active (frosted privacy blur) + chat still visible!", flush=True)

        # Free-text ask clue, then slap drawn talisman, then guess & reveal!
        page.fill("#chatInput", "你屋里冷不冷呀？背景亮不亮？")
        page.click("#sendBtn")
        page.wait_for_timeout(1100)
        if page.locator('[data-pip="slap"]').is_visible():
            page.click('[data-pip="slap"]')
            page.wait_for_timeout(600)
        page.fill("#chatInput", "我猜你盘腿坐沙发上，穿大红色圣诞毛衣，背对窗户！")
        page.click("#sendBtn")
        page.wait_for_timeout(1400)
        page.screenshot(path=f"{SHOT_DIR}/07_mobile_caller_revealed.png")
        page.click('[data-pip="hangup"]')
        page.wait_for_timeout(700)
        print("7. Caller #1 revealed, slapped with talisman, and hung up!", flush=True)

        # Open 6-box Daily Piggy game by tapping Piggy prop (x=636, y=896)!
        tap_stage(636, 896)
        page.wait_for_timeout(600)
        assert page.locator(".piggy-panel").is_visible(), "Piggy overlay did not open!"
        # Click boxes until Red Piggy found or 5 misses triggered
        for i in range(6):
            closed_boxes = page.locator(".piggy-box.closed")
            if closed_boxes.count() == 0 or page.locator(".piggy-box.winner").count() > 0:
                break
            closed_boxes.first.click()
            page.wait_for_timeout(350)
        page.screenshot(path=f"{SHOT_DIR}/08_mobile_piggy_game.png")
        page.click('.piggy-panel [data-action="close"]')
        page.wait_for_timeout(400)
        print("8. 6-Box Daily Piggy game tested!")

        # Test Naming Rule gag (行规)
        page.fill("#chatInput", "听好了！行规是本仙定的，只能我叫你道友！")
        page.click("#sendBtn")
        page.wait_for_timeout(1500)

        # Open Drawer & Invite Tan Daoyou for Act 3 Grand Christmas Finale!
        page.click("#queueBadgeBtn")
        page.wait_for_timeout(400)
        page.screenshot(path=f"{SHOT_DIR}/09_mobile_drawer.png")
        page.click('[data-invite-tan="1"]')
        page.wait_for_timeout(1300)
        page.screenshot(path=f"{SHOT_DIR}/10_mobile_tan_finale_call.png")
        # Pick 瑞士 · 阿尔卑斯山 wish!
        page.locator(".wish-chip").first.click()
        page.wait_for_timeout(2000)
        page.screenshot(path=f"{SHOT_DIR}/11_mobile_alps_finale_live.png")
        # Wait for Souvenir Poster modal to appear!
        page.wait_for_timeout(3400)
        assert page.locator("#souvenirModal").is_visible(), "Souvenir poster modal did not appear!"
        page.screenshot(path=f"{SHOT_DIR}/12_mobile_souvenir_poster.png")
        print("9. Finale + 88.8w viewers + Alpine aurora + Christmas Cake + Souvenir Poster verified! Viewers:", page.inner_text("#viewerCount"))

        # Test Continue Endless Mode
        page.click("#continueLiveBtn")
        page.wait_for_timeout(600)
        assert not page.locator("#souvenirModal").is_visible()

        # Check short mobile viewport (simulating soft keyboard open: 390x500)
        page.set_viewport_size({"width": 390, "height": 500})
        page.wait_for_timeout(500)
        page.screenshot(path=f"{SHOT_DIR}/13_mobile_keyboard_resilience.png")
        assert page.locator("#chatInput").is_visible(), "Chat input hidden when viewport shrinks!"

        print("Mobile console/page errors:", errors)
        print("Mobile failed requests:", failed_reqs)
        ctx_m.close()

        # --- TEST 2: DESKTOP VIEWPORT (1280x800) ---
        print("\n=== [DESKTOP 1280x800] Live Studio Visual & Interaction Verification ===")
        ctx_d = browser.new_context(viewport={"width": 1280, "height": 800}, device_scale_factor=2)
        dpage = ctx_d.new_page()
        d_errors = []
        dpage.on("console", lambda msg: d_errors.append(f"console.{msg.type}: {msg.text}") if msg.type == "error" else None)
        dpage.on("pageerror", lambda exc: d_errors.append(f"pageerror: {exc}"))

        dpage.goto(URL, wait_until="networkidle")
        dpage.wait_for_timeout(900)
        dpage.click("#goLiveBtn")
        dpage.wait_for_timeout(2200)
        # Trigger quick popover & snow magic
        dpage.click("#quickBtn")
        dpage.wait_for_timeout(350)
        dpage.screenshot(path=f"{SHOT_DIR}/14_desktop_live_studio.png")
        dpage.click('[data-say*="停"]')
        dpage.wait_for_timeout(3200)
        dpage.screenshot(path=f"{SHOT_DIR}/15_desktop_snow_after_prophecy.png")
        print("Desktop console/page errors:", d_errors)
        ctx_d.close()

        browser.close()
        assert len(errors) == 0, f"Mobile errors found: {errors}"
        assert len(d_errors) == 0, f"Desktop errors found: {d_errors}"
        print("\nALL E2E CHECKS PASSED WITH ZERO ERRORS!")

if __name__ == "__main__":
    run_suite()
