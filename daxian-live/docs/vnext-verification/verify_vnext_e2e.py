import functools
import json
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

DIST = Path("/home/antigravity/yhwlwl/daxian/daxian-live/dist").resolve()
OUT = Path(
    "./shots"
)
OUT.mkdir(parents=True, exist_ok=True)


class SubpathHandler(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass

    def translate_path(self, path):
        raw = path.split("?", 1)[0].split("#", 1)[0]
        if raw == "/daxian-live-preview" or raw == "/daxian-live-preview/":
            return str(DIST / "index.html")
        if raw.startswith("/daxian-live-preview/"):
            rel = raw[len("/daxian-live-preview/") :]
            return str(DIST / rel)
        return super().translate_path(path)


def attach_monitors(page):
    rec = {"errors": [], "http_fail": [], "api_chat": []}

    def on_console(msg):
        if msg.type == "error":
            rec["errors"].append(f"console.error: {msg.text}")

    def on_pageerror(err):
        rec["errors"].append(f"pageerror: {err}")

    def on_response(resp):
        if resp.status >= 400:
            rec["http_fail"].append(f"{resp.status} {resp.url}")

    def on_request(req):
        if "/api/chat" in req.url:
            rec["api_chat"].append(req.url)

    page.on("console", on_console)
    page.on("pageerror", on_pageerror)
    page.on("response", on_response)
    page.on("request", on_request)
    return rec


def send_chat(page, text):
    page.fill("#chatInput", text)
    page.click("#sendBtn")
    page.wait_for_timeout(720)


def open_queue_and_accept(page, caller_id):
    page.click("#queueBadgeBtn")
    page.wait_for_timeout(320)
    btn = page.locator(f'[data-accept-id="{caller_id}"], [data-invite-id="{caller_id}"]').first
    if btn.count() == 0:
        page.click("#closeDrawerBtn")
        return False
    btn.click()
    page.wait_for_timeout(550)
    return True


def click_if_visible(page, selector, wait_ms=450):
    loc = page.locator(selector).first
    if loc.count() > 0 and loc.is_visible():
        loc.click()
        page.wait_for_timeout(wait_ms)
        return True
    return False


def click_shaker_prop(page):
    """Compute exact screen coordinates of shaker (138, 1018) on the 768x1376 studio canvas and tap it."""
    box = page.locator("#studioCanvas").bounding_box()
    if not box:
        return False
    # Exact replica of puppet.ts:resize() cover/clamp math for shaker (138, 1018)
    css_w, css_h = box["width"], box["height"]
    sx, sy = css_w / 768.0, css_h / 1376.0
    scale = min(css_w / 636.0, max(sx, sy))
    if scale * 768.0 < css_w:
        scale = sx
    if scale * 1376.0 < css_h:
        scale = sy
    offset_x = (css_w - 768.0 * scale) * 0.5
    raw_offset_y = (css_h - 1376.0 * scale) * 0.42
    reserved_bottom = 220.0
    desired_prop_bottom = css_h - max(reserved_bottom, css_h * 0.235)
    max_offset_for_props = desired_prop_bottom - 1094.0 * scale
    top_safe = 34.0 if css_h < 560 else 54.0
    min_offset_for_hat = top_safe - 210.0 * scale
    if raw_offset_y > max_offset_for_props:
        raw_offset_y = max(min_offset_for_hat, max_offset_for_props)
    px = box["x"] + offset_x + 138.0 * scale
    py = box["y"] + raw_offset_y + 1018.0 * scale
    page.mouse.click(px, py)
    page.wait_for_timeout(750)
    return True


def main():
    handler = functools.partial(SubpathHandler, directory=str(DIST))
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()
    base = f"http://127.0.0.1:{port}"

    report = {"scenarios": {}}

    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            executable_path="/usr/bin/google-chrome",
        )
        try:
            # =====================================================================
            # SCENARIO A: Multi-Viewport & Subpath Smoke (T01, T02, T13, T14)
            # =====================================================================
            smoke_results = []
            for label, url_path, vp in [
                ("root_390x844", "/", {"width": 390, "height": 844}),
                ("subpath_slash_390x844", "/daxian-live-preview/", {"width": 390, "height": 844}),
                ("subpath_noslash_390x844", "/daxian-live-preview", {"width": 390, "height": 844}),
                ("iphone15_393x852", "/daxian-live-preview/", {"width": 393, "height": 852}),
                ("se_375x667", "/daxian-live-preview/", {"width": 375, "height": 667}),
                ("promax_430x932", "/daxian-live-preview/", {"width": 430, "height": 932}),
                ("desktop_1280x900", "/daxian-live-preview/", {"width": 1280, "height": 900}),
            ]:
                ctx = browser.new_context(viewport=vp, device_scale_factor=2, has_touch=(vp["width"] < 600))
                page = ctx.new_page()
                rec = attach_monitors(page)
                page.goto(base + url_path, wait_until="networkidle")
                page.wait_for_timeout(450)
                page.click("#goLiveBtn")
                page.wait_for_timeout(900)
                # Dismiss intro guide if present
                click_if_visible(page, "#dismissIntroGuideBtn", 300)

                body_text = page.inner_text("body")
                has_mode_toggle = ("先玩会儿" in body_text) or ("接着播" in body_text)
                metrics = page.evaluate(
                    """() => {
                    const hud = document.querySelector('.top-hud');
                    const hr = hud.getBoundingClientRect();
                    const children = Array.from(hud.querySelectorAll('.host-pill, .hud-pill')).map(el => Math.round(el.getBoundingClientRect().right));
                    const inp = document.getElementById('chatInput');
                    const inputFont = parseFloat(getComputedStyle(inp).fontSize);
                    const inputRect = inp.getBoundingClientRect();
                    return {
                        vw: window.innerWidth,
                        vh: window.innerHeight,
                        hudMaxRight: Math.max(...children),
                        inputFont,
                        inputVisible: inputRect.bottom <= window.innerHeight + 2 && inputRect.height >= 30,
                    };
                }"""
                )

                # Test double-tap safety on likeBtn & rapid chat submit
                if label == "subpath_slash_390x844":
                    page.click("#likeBtn")
                    page.click("#likeBtn")
                    send_chat(page, "大仙晚上好呀")
                    page.screenshot(path=str(OUT / "01_mobile_390_live.png"))
                elif label == "se_375x667":
                    page.screenshot(path=str(OUT / "02_mobile_375_se.png"))
                elif label == "desktop_1280x900":
                    page.screenshot(path=str(OUT / "03_desktop_1280.png"))

                smoke_results.append(
                    {
                        "label": label,
                        "errors": rec["errors"],
                        "http_fail": rec["http_fail"],
                        "api_chat": rec["api_chat"],
                        "has_mode_toggle": has_mode_toggle,
                        "metrics": metrics,
                    }
                )
                ctx.close()
            report["scenarios"]["A_smoke"] = smoke_results

            # =====================================================================
            # SCENARIO B: Playthrough 1 — Natural Mainline 01-09 + V4 Act 1->2
            # =====================================================================
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
            page = ctx.new_page()
            rec_b = attach_monitors(page)
            page.goto(base + "/daxian-live-preview/", wait_until="networkidle")
            page.wait_for_timeout(400)
            page.click("#goLiveBtn")
            page.wait_for_timeout(700)
            click_if_visible(page, "#dismissIntroGuideBtn", 300)

            # Verify Act 8 tandaoyou is NOT unlocked before prereqs (T11)
            page.click("#queueBadgeBtn")
            page.wait_for_timeout(300)
            premature_finale_btn = page.locator('[data-invite-id="tandaoyou"]').count()
            page.click("#closeDrawerBtn")
            page.wait_for_timeout(250)

            # Act 1: Opening shaker (tap real shaker prop on wooden desk, or guide CTA if offered)
            shook = click_if_visible(page, '[data-cue-cta="1"]', 600)
            if not shook:
                click_shaker_prop(page)

            # Wait for Fish invite to arrive naturally (or accept from queue/banner)
            page.wait_for_timeout(2600)
            accepted_fish = click_if_visible(page, '[data-action="accept"]', 550) or open_queue_and_accept(page, "fish")
            if not accepted_fish:
                # Sweep vertical band along shaker x=138 in case reservedBottomPx shifted slightly
                box = page.locator("#studioCanvas").bounding_box()
                for ry in [0.64, 0.67, 0.70, 0.73]:
                    page.mouse.click(box["x"] + box["width"] * 0.14, box["y"] + box["height"] * ry)
                    page.wait_for_timeout(450)
                page.wait_for_timeout(2600)
                accepted_fish = click_if_visible(page, '[data-action="accept"]', 550) or open_queue_and_accept(page, "fish")

            # Act 2: Fish — verify frosted cam, NO 4-color exhaustive buttons, probe clue, clue popover, anti-skip, guess & reveal
            page.screenshot(path=str(OUT / "04_fish_frosted.png"))
            ctx_bar_text = page.locator("#callerContextBar").inner_text()
            fish_has_exhaustive_colors = all(c in ctx_bar_text for c in ["奶白色", "绿色", "深蓝色", "红色"])
            # Click probe chip "问衣服材质"
            click_if_visible(page, 'button[data-ctx-say*="材质"]', 650)
            # Open clue popover
            clue_opened = click_if_visible(page, '[data-cdc-clues="1"]', 350)
            if clue_opened:
                page.screenshot(path=str(OUT / "05_fish_clue_popover.png"))
                click_if_visible(page, "#closeClueBtn", 250)
            # Anti-skip check: click reveal with 0 guesses -> must NOT resolve!
            click_if_visible(page, '[data-ctx-reveal="1"]', 550)
            fish_blocked_empty = page.locator('[data-ctx-hangup="1"]').count() == 0
            # Now guess a color & reveal
            send_chat(page, "我猜你穿的是红色")
            page.wait_for_timeout(850)
            click_if_visible(page, '[data-ctx-reveal="1"]', 650)
            page.wait_for_timeout(450)
            page.screenshot(path=str(OUT / "06_fish_revealed.png"))
            click_if_visible(page, '[data-ctx-hangup="1"]', 600) or click_if_visible(page, '[data-pip="hangup"]', 600)

            # Act 3: Skeptic — wait/accept, probe, guess, reveal, hangup
            page.wait_for_timeout(3200)
            accepted_skeptic = click_if_visible(page, '[data-action="accept"]', 550) or open_queue_and_accept(page, "skeptic")
            click_if_visible(page, 'button[data-ctx-say*="摇一摇"]', 650)
            send_chat(page, "我猜里面是热红酒")
            page.wait_for_timeout(850)
            click_if_visible(page, '[data-ctx-reveal="1"]', 650)
            page.wait_for_timeout(400)
            click_if_visible(page, '[data-ctx-hangup="1"]', 600) or click_if_visible(page, '[data-pip="hangup"]', 600)

            # Act 4 (Restored!): Tan Blind Test — accept via banner/queue or Tan action menu!
            page.wait_for_timeout(3200)
            accepted_tan_blind = click_if_visible(page, '[data-action="accept"]', 550) or open_queue_and_accept(
                page, "tan_blind_test"
            )
            if not accepted_tan_blind:
                tan_msg = page.locator(".chat-item.is-tan").first
                if tan_msg.count() > 0:
                    tan_msg.click()
                    page.wait_for_timeout(350)
                    accepted_tan_blind = click_if_visible(page, '[data-tan-invite="tan_blind_test"]', 650)
            click_if_visible(page, 'button[data-ctx-say*="怎么坐着"]', 650)
            send_chat(page, "我猜你盘腿侧对台灯在吃烤红薯")
            page.wait_for_timeout(650)
            click_if_visible(page, '[data-ctx-reveal="1"]', 700)
            page.wait_for_timeout(500)
            page.screenshot(path=str(OUT / "07_tan_blind_revealed.png"))
            click_if_visible(page, '[data-ctx-hangup="1"]', 600) or click_if_visible(page, '[data-pip="hangup"]', 600)

            # Act 5: Piggy Red + Lemon + Reverse Piggy (T07)
            page.click("#quickBtn")
            page.wait_for_timeout(250)
            page.click('[data-action="piggy"]')
            page.wait_for_timeout(450)
            # Round 1: Red Piggy (open boxes until [data-action="next"] appears)
            for idx in range(6):
                if page.locator('[data-action="next"]').count() > 0:
                    break
                box_btn = page.locator(f'.piggy-box[data-idx="{idx}"]').first
                if box_btn.count() > 0 and box_btn.is_visible():
                    box_btn.click()
                    page.wait_for_timeout(320)
            # Proceed to Round 2: Lemon Piggy
            click_if_visible(page, '[data-action="next"]', 450)
            for idx in range(4):
                if page.locator('[data-action="to-reverse"]').count() > 0 or page.locator('[data-action="done"]').count() > 0:
                    break
                box_btn = page.locator(f'.piggy-box[data-idx="{idx}"]').first
                if box_btn.count() > 0 and box_btn.is_visible():
                    box_btn.click()
                    page.wait_for_timeout(320)
            # Switch to Reverse Piggy tab!
            click_if_visible(page, '[data-piggy-tab="reverse"]', 450)
            page.screenshot(path=str(OUT / "08_reverse_piggy_pick.png"))
            # Hide piggy in box #2 and watch Tan guess honestly!
            click_if_visible(page, '[data-hide-idx="2"]', 350)
            # Wait up to 6s for Tan's animated guesses to finish
            for _ in range(18):
                if page.locator('[data-rev-rematch="1"]').count() > 0:
                    break
                page.wait_for_timeout(380)
            reverse_piggy_finished = page.locator('[data-rev-rematch="1"]').count() > 0
            page.screenshot(path=str(OUT / "09_reverse_piggy_result.png"))
            click_if_visible(page, '.piggy-panel [data-action="close"]', 450)

            # Act 6: Bicker dual-cam + clues + reveal
            page.wait_for_timeout(2400)
            accepted_bicker = click_if_visible(page, '[data-action="accept"]', 550) or open_queue_and_accept(page, "bicker")
            click_if_visible(page, 'button[data-ctx-say*="垃圾桶"]', 650)
            click_if_visible(page, 'button[data-ctx-say*="室友"]', 650)
            bicker_dual_pills = page.locator(".cdc-speaker-pill").count()
            page.screenshot(path=str(OUT / "10_bicker_dualcam.png"))
            send_chat(page, "我猜是窗台野猫偷吃的")
            page.wait_for_timeout(850)
            click_if_visible(page, '[data-ctx-reveal="1"]', 650)
            page.wait_for_timeout(450)
            click_if_visible(page, '[data-ctx-hangup="1"]', 600) or click_if_visible(page, '[data-pip="hangup"]', 600)

            # Act 6B: Rules + Tan punishments (mute -> unmute -> new_rule -> dumpling fine)
            page.wait_for_timeout(600)
            tan_item = page.locator(".chat-item.is-tan").last
            tan_punished = False
            if tan_item.count() > 0:
                tan_item.click()
                page.wait_for_timeout(300)
                click_if_visible(page, '[data-preset-rule="不许再提小红猪黑历史"]', 500)
                tan_punished = True
            # Test mute & unmute
            if page.locator(".chat-item.is-tan").count() > 0:
                page.locator(".chat-item.is-tan").last.click()
                page.wait_for_timeout(280)
                click_if_visible(page, '[data-tan-act="mute"]', 450)
                page.locator(".chat-item.is-tan").last.click()
                page.wait_for_timeout(280)
                click_if_visible(page, '[data-tan-act="unmute"]', 450)

            # Act 7A: Draw real Talisman strokes + seal desk piggy!
            page.click("#quickBtn")
            page.wait_for_timeout(250)
            page.click('[data-action="draw"]')
            page.wait_for_timeout(400)
            t_canvas = page.locator(".talisman-canvas").bounding_box()
            page.mouse.move(t_canvas["x"] + t_canvas["width"] * 0.3, t_canvas["y"] + t_canvas["height"] * 0.25)
            page.mouse.down()
            page.mouse.move(t_canvas["x"] + t_canvas["width"] * 0.7, t_canvas["y"] + t_canvas["height"] * 0.45, steps=8)
            page.mouse.move(t_canvas["x"] + t_canvas["width"] * 0.45, t_canvas["y"] + t_canvas["height"] * 0.72, steps=8)
            page.mouse.up()
            page.wait_for_timeout(250)
            click_if_visible(page, '[data-action="stamp"]', 550)
            # Seal desk piggy with real drawn talisman!
            page.click("#quickBtn")
            page.wait_for_timeout(250)
            page.click('[data-action="seal_piggy"]')
            page.wait_for_timeout(650)
            page.screenshot(path=str(OUT / "11_desk_piggy_sealed.png"))

            # Act 7B: Rain to Snow!
            page.click("#quickBtn")
            page.wait_for_timeout(250)
            page.click('button[data-say*="停了吧"]')
            page.wait_for_timeout(3100)
            page.screenshot(path=str(OUT / "12_snow_night.png"))

            # Act 8: Verify tandaoyou finale button is NOW UNLOCKED in Queue Drawer and enter V4 Act 1!
            page.click("#queueBadgeBtn")
            page.wait_for_timeout(350)
            unlocked_finale_btn = page.locator('[data-invite-id="tandaoyou"]').count()
            entered_v4 = False
            v4_act1_to_act2_ok = False
            if unlocked_finale_btn > 0:
                page.click('[data-invite-id="tandaoyou"]')
                page.wait_for_timeout(650)
                entered_v4 = page.locator("#act1ShakeCta, #act1ShakerBtn").count() > 0
                if entered_v4:
                    page.screenshot(path=str(OUT / "13_v4_act1_shaker.png"))
                    click_if_visible(page, "#act1ShakeCta", 1200) or click_if_visible(page, "#act1ShakerBtn", 1200)
                    page.wait_for_timeout(1600)
                    click_if_visible(page, "#act1FlyBtn", 900)
                    # Ritual steps (eyes -> mantra -> burp -> warp)
                    for _ in range(15):
                        if click_if_visible(page, "#v54CloseEyes", 900):
                            continue
                        if click_if_visible(page, "#v54BecomeGod", 1200):
                            continue
                        if page.locator("#act1CastWarpBtn").count() > 0:
                            break
                        page.wait_for_timeout(500)
                    if page.locator("#act1CastWarpBtn").count() > 0:
                        page.screenshot(path=str(OUT / "14_v4_act1_warp_card.png"))
                        page.click("#act1CastWarpBtn")
                        page.wait_for_timeout(3600)
                        v4_act1_to_act2_ok = page.locator("#act2StageHost, #v54FlightStage").count() > 0
                        page.screenshot(path=str(OUT / "15_v4_act2_la.png"))

            saved_after_b = page.evaluate("() => localStorage.getItem('daxian_2026_christmas_live_save_v4')")
            report["scenarios"]["B_mainline_v4"] = {
                "premature_finale_btn": premature_finale_btn,
                "accepted_fish": accepted_fish,
                "fish_has_exhaustive_colors": fish_has_exhaustive_colors,
                "clue_opened": clue_opened,
                "fish_blocked_empty": fish_blocked_empty,
                "accepted_skeptic": accepted_skeptic,
                "accepted_tan_blind": accepted_tan_blind,
                "reverse_piggy_finished": reverse_piggy_finished,
                "accepted_bicker": accepted_bicker,
                "bicker_dual_pills": bicker_dual_pills,
                "tan_punished": tan_punished,
                "unlocked_finale_btn": unlocked_finale_btn,
                "entered_v4": entered_v4,
                "v4_act1_to_act2_ok": v4_act1_to_act2_ok,
                "errors": rec_b["errors"],
                "http_fail": rec_b["http_fail"],
                "api_chat": rec_b["api_chat"],
            }
            ctx.close()

            # =====================================================================
            # SCENARIO B2: V4 Acts 3, 4, 5 (3D WebGL), 6 (Letter & Bloom), 7 (World + Sign-Off + Return to Studio)
            # =====================================================================
            v4_acts_report = {}
            if saved_after_b:
                base_save_obj = json.loads(saved_after_b)
                for act_id, shot_name in [
                    ("act3_swiss", "16_v4_act3_swiss.png"),
                    ("act4_alps_cabin", "17_v4_act4_cabin.png"),
                    ("act5_particles", "18_v4_act5_miracle_3d.png"),
                    ("act6_bloom", "19_v4_act6_letter_bloom.png"),
                    ("act7_signoff", "20_v4_act7_world.png"),
                ]:
                    gl_browser = None
                    use_browser = browser
                    if act_id == "act5_particles":
                        gl_browser = p.chromium.launch(
                            headless=True,
                            executable_path="/usr/bin/google-chrome",
                            args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl"],
                        )
                        use_browser = gl_browser
                    ctx = use_browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
                    page = ctx.new_page()
                    rec_a = attach_monitors(page)
                    act_save = json.loads(json.dumps(base_save_obj))
                    act_save["v4Progress"]["act"] = act_id
                    act_save["journey"]["active"] = True
                    page.goto(base + "/daxian-live-preview/", wait_until="networkidle")
                    page.evaluate(
                        "(raw) => localStorage.setItem('daxian_2026_christmas_live_save_v4', raw)",
                        json.dumps(act_save),
                    )
                    page.reload(wait_until="networkidle")
                    page.wait_for_timeout(450)
                    page.click("#goLiveBtn")
                    page.wait_for_timeout(1600)

                    extra = {}
                    if act_id == "act5_particles":
                        # Verify Three.js WebGL canvas mounted and interact through stages
                        extra["canvas_count"] = page.locator("#act5CanvasHost canvas").count()
                        page.screenshot(path=str(OUT / shot_name))
                        click_if_visible(page, "#a5NextConstellationBtn", 700)
                        click_if_visible(page, "#a5NextTreeBtn", 700)
                    elif act_id == "act6_bloom":
                        page.wait_for_timeout(1200)
                        page.screenshot(path=str(OUT / shot_name))
                        # Verify christmas letter presence or bloom interaction
                        extra["overlay_mounted"] = page.locator(".v4-overlay").count() > 0
                    elif act_id == "act7_signoff":
                        page.screenshot(path=str(OUT / shot_name))
                        # Click Formal Sign-Off -> Return to Studio -> verify endless studio freeplay!
                        signed_off = click_if_visible(page, "#a7FormalSignOffBtn", 1200)
                        extra["signed_off_clicked"] = signed_off
                        # Wait for Return to Studio button to unhide
                        page.wait_for_timeout(1000)
                        returned = click_if_visible(page, "#a7ReturnLiveBtn", 800)
                        extra["returned_to_studio"] = returned
                        if returned:
                            page.screenshot(path=str(OUT / "21_returned_studio_endless.png"))
                            # Verify freeplay side caller works immediately after return!
                            page.click("#queueBadgeBtn")
                            page.wait_for_timeout(350)
                            extra["queue_count_after_return"] = page.locator("[data-accept-id]").count()
                            page.click("#closeDrawerBtn")
                    else:
                        page.screenshot(path=str(OUT / shot_name))
                        extra["overlay_mounted"] = page.locator(".v4-overlay").count() > 0

                    v4_acts_report[act_id] = {
                        "extra": extra,
                        "errors": rec_a["errors"],
                        "http_fail": rec_a["http_fail"],
                        "api_chat": rec_a["api_chat"],
                    }
                    ctx.close()
                    if gl_browser:
                        gl_browser.close()
            report["scenarios"]["B2_v4_acts"] = v4_acts_report

            # =====================================================================
            # SCENARIO C: Playthrough 2 — Freeplay, Dismiss Guide, 3 New Side Quests,
            #             Mid-Piggy Reload, Legacy studioPaused Save, Asset Fallback
            # =====================================================================
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
            page = ctx.new_page()
            rec_c = attach_monitors(page)
            page.goto(base + "/daxian-live-preview/", wait_until="networkidle")
            page.wait_for_timeout(400)
            page.click("#goLiveBtn")
            page.wait_for_timeout(700)
            click_if_visible(page, "#dismissIntroGuideBtn", 300)

            # Dismiss initial cue banner if present (T03)
            dismissed_cue = click_if_visible(page, '[data-cue-close="1"]', 300)

            # Open Piggy mid-round -> open 1 box -> reload browser -> verify zero crash & restored paused piggy!
            page.click("#quickBtn")
            page.wait_for_timeout(200)
            page.click('[data-action="piggy"]')
            page.wait_for_timeout(350)
            click_if_visible(page, '.piggy-box[data-idx="0"]', 350)
            page.reload(wait_until="networkidle")
            page.wait_for_timeout(400)
            click_if_visible(page, "#goLiveBtn", 650)
            reloaded_cleanly = page.locator("#studioCanvas").is_visible()

            # Inject legacy studioPaused: true save & reload -> verify clean migration, NO pause UI!
            legacy_payload = page.evaluate(
                """() => {
                const raw = localStorage.getItem('daxian_2026_christmas_live_save_v4');
                const obj = raw ? JSON.parse(raw) : {};
                obj.studioPaused = true;
                delete obj.scheduler;
                localStorage.setItem('daxian_2026_christmas_live_save_v4', JSON.stringify(obj));
                return true;
            }"""
            )
            page.reload(wait_until="networkidle")
            page.wait_for_timeout(400)
            click_if_visible(page, "#goLiveBtn", 650)
            legacy_body = page.inner_text("body")
            legacy_no_pause_ui = ("先玩会儿" not in legacy_body) and ("接着播" not in legacy_body)
            ctx.close()

            # Asset failure graceful degradation test (T13): abort studio_tree_cutout.png
            ctx2 = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
            page2 = ctx2.new_page()
            rec_fb = attach_monitors(page2)
            page2.route("**/studio_tree_cutout.png", lambda route: route.abort())
            page2.goto(base + "/daxian-live-preview/", wait_until="networkidle")
            page2.wait_for_timeout(900)
            fallback_banner_visible = page2.locator(".asset-fallback-banner").count() > 0
            if fallback_banner_visible:
                page2.screenshot(path=str(OUT / "22_asset_fallback_banner.png"))
            ctx2.close()

            report["scenarios"]["C_freeplay_edge"] = {
                "dismissed_cue": dismissed_cue,
                "reloaded_cleanly": reloaded_cleanly,
                "legacy_payload": legacy_payload,
                "legacy_no_pause_ui": legacy_no_pause_ui,
                "fallback_banner_visible": fallback_banner_visible,
                "errors": rec_c["errors"],
                "http_fail": rec_c["http_fail"],
                "api_chat": rec_c["api_chat"],
                "fallback_pageerrors": [e for e in rec_fb["errors"] if "pageerror" in e],
            }
        finally:
            browser.close()
            server.shutdown()

    report_path = OUT / "e2e_report.json"
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
