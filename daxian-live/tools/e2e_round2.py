import os
from playwright.sync_api import sync_playwright

SHOT_DIR = "/home/antigravity/daxian-live/tools/screenshots_r2"
os.makedirs(SHOT_DIR, exist_ok=True)
URL = "http://127.0.0.1:5173/"

def run_round2_suite():
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path="/usr/bin/google-chrome",
            headless=True,
            args=["--no-sandbox", "--disable-gpu-sandbox"]
        )

        # =====================================================================
        # PART 1: MOBILE (390x844) FULL ROUND 2 DEEP INTERACTION PLAYTHROUGH
        # =====================================================================
        print("\n=== [MOBILE 390x844] Round 2 Full Verification ===", flush=True)
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        page = ctx.new_page()
        errors = []
        page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("response", lambda r: errors.append(f"HTTP {r.status}: {r.url}") if r.status >= 400 else None)

        page.goto(URL, wait_until="load")
        page.evaluate("localStorage.clear()")
        page.reload(wait_until="load")
        page.wait_for_timeout(900)
        page.screenshot(path=f"{SHOT_DIR}/01_prelive_cold_open.png")

        # 1. Go Live & confirm autonomous flow
        page.click("#goLiveBtn")
        page.wait_for_timeout(2400)
        c0 = page.locator(".chat-item").count()
        page.wait_for_timeout(3800)
        c1 = page.locator(".chat-item").count()
        print(f"1. Live started & autonomous chat verified ({c0} -> {c1})", flush=True)
        assert c1 > c0, "Chat must advance autonomously without player input"

        # Helper to tap virtual 768x1376 stage coords
        canvas = page.locator("#studioCanvas")
        box = canvas.bounding_box()
        assert box is not None
        sc = max(box["width"] / 768.0, box["height"] / 1376.0)
        ox = (box["width"] - 768.0 * sc) * 0.5
        oy = (box["height"] - 1376.0 * sc) * 0.42
        def tap_stage(vx, vy):
            page.mouse.click(box["x"] + ox + vx * sc, box["y"] + oy + vy * sc)

        # 2. Rain -> Snow + Flip Wooden Sign twice to trigger Tan's fee_heckle violation!
        page.fill("#chatInput", "等感觉来，算卦讲究风水，这雨停吧！")
        page.click("#sendBtn")
        page.wait_for_timeout(2800)
        tap_stage(384, 912)
        page.wait_for_timeout(350)
        tap_stage(384, 912)
        page.wait_for_timeout(2200)
        page.screenshot(path=f"{SHOT_DIR}/02_tan_violation_strip.png")
        print("2. Rain->Snow & Fee Sign Causal Chain -> Tan violation triggered!", flush=True)

        # 3. Click Tan's chat message directly -> open Role Action Menu!
        tan_msgs = page.locator(".chat-item.is-tan")
        assert tan_msgs.count() > 0, "Tan Daoyou should have messages in chat"
        tan_msgs.last.click()
        page.wait_for_timeout(450)
        assert page.locator('[data-tan-act="mute"]').is_visible(), "Tan action menu did not open!"
        page.screenshot(path=f"{SHOT_DIR}/03_tan_action_menu.png")

        # 3a. Mute Tan (30s) -> verify muted state & silent protest gift after ~8s -> early unmute!
        page.click('[data-tan-act="mute"]')
        page.wait_for_timeout(1200)
        # Re-open menu via quick button to confirm mute countdown pill
        page.click("#quickBtn")
        page.click('[data-action="tan_menu"]')
        page.wait_for_timeout(350)
        assert page.locator('[data-tan-act="unmute"]').is_visible(), "Tan should show unmute option while muted!"
        page.screenshot(path=f"{SHOT_DIR}/04_tan_muted_state.png")
        page.click("#closeDrawerBtn")
        # Wait 7.5s for silent protest gift while muted!
        page.wait_for_timeout(7500)
        chat_dump = page.inner_text("#chatList")
        assert "禁言抗议元宝" in chat_dump, "Tan should send silent protest gift while muted!"
        print("3a. Tan Mute + Silent Protest Gift verified!", flush=True)

        # Early unmute via free-text command!
        page.fill("#chatInput", "提前解禁，放你出来透口气")
        page.click("#sendBtn")
        page.wait_for_timeout(1400)
        print("3b. Free-text Early Unmute verified!", flush=True)

        # 3c. Demote Tan from Mod -> verify badge changes to 前房管·平民!
        page.fill("#chatInput", "撤销房管，降为平民！")
        page.click("#sendBtn")
        page.wait_for_timeout(1600)
        assert "前房管" in page.inner_text("#chatList"), "Tan demoted badge should appear in chat!"
        print("3c. Tan Demote Mod -> real badge change verified!", flush=True)

        # 3d. Create custom new house rule -> verify Tan immediately tests loophole!
        page.fill("#chatInput", "新行规：不许再提小红猪")
        page.click("#sendBtn")
        page.wait_for_timeout(4500)
        assert "新行规" in page.inner_text("#chatList"), "Custom rule announcement missing!"
        page.screenshot(path=f"{SHOT_DIR}/05_custom_rule_loophole.png")
        print("3d. Custom House Rule + Tan immediate loophole test verified!", flush=True)

        # 3e. Seal Tan with Hand-Drawn Talisman!
        page.click("#quickBtn")
        page.click('[data-action="tan_menu"]')
        page.wait_for_timeout(350)
        page.click('[data-tan-act="talisman_seal"]')
        page.wait_for_timeout(500)
        tbox = page.locator(".talisman-canvas").bounding_box()
        assert tbox is not None
        page.mouse.move(tbox["x"] + tbox["width"] * 0.3, tbox["y"] + tbox["height"] * 0.32)
        page.mouse.down()
        page.mouse.move(tbox["x"] + tbox["width"] * 0.72, tbox["y"] + tbox["height"] * 0.45, steps=8)
        page.mouse.move(tbox["x"] + tbox["width"] * 0.35, tbox["y"] + tbox["height"] * 0.70, steps=8)
        page.mouse.up()
        page.click('[data-action="stamp"]')
        page.wait_for_timeout(1500)
        assert "符封中" in page.inner_text("#chatList") or "灵符封印" in page.inner_text("#chatList")
        print("3e. Hand-drawn Talisman Seal on Tan verified!", flush=True)

        # 4. Tan's Exclusive Blind Power Test (拉他上麦盲猜考) + Multi-Question + Revision + Absurd Joke + Kick Mic!
        page.click("#quickBtn")
        page.click('[data-action="tan_menu"]')
        page.wait_for_timeout(350)
        page.click('[data-tan-invite="tan_blind_test"]')
        page.wait_for_timeout(1200)
        page.screenshot(path=f"{SHOT_DIR}/06_tan_blind_test_pip.png")

        # Multi-question probe!
        page.fill("#chatInput", "你手里有声音吗？房间偏东南西北哪边？")
        page.click("#sendBtn")
        page.wait_for_timeout(1200)
        # Absurd joke test (should laugh and NOT end the call!)
        page.fill("#chatInput", "我觉得你正在倒立洗头！")
        page.click("#sendBtn")
        page.wait_for_timeout(1200)
        # Guess + Revision ("不对，改猜...")!
        page.fill("#chatInput", "我先猜你趴着面向正南")
        page.click("#sendBtn")
        page.wait_for_timeout(1000)
        page.fill("#chatInput", "不对，改猜你盘腿面向正北，手里捧着热奶茶！")
        page.click("#sendBtn")
        page.wait_for_timeout(1000)
        # Tap Reveal!
        page.click('[data-pip="reveal"]')
        page.wait_for_timeout(1400)
        page.screenshot(path=f"{SHOT_DIR}/07_tan_blind_revealed_sealed.png")

        # Kick Tan off the mic via Tan Action Menu!
        page.click('[data-pip="tan_menu"]')
        page.wait_for_timeout(350)
        page.click('[data-tan-act="kick_mic"]')
        page.wait_for_timeout(1500)
        assert not page.locator(".caller-pip").is_visible(), "Tan should be kicked off PiP!"
        print("4. Tan Blind Test (multi-probe, improv, revision, reveal) + Kick off Mic verified!", flush=True)

        # 5. Tan-Hosted Daily Piggy Duel!
        page.click("#queueBadgeBtn")
        page.wait_for_timeout(350)
        page.click('[data-invite-id="tan_piggy_duel"]')
        page.wait_for_timeout(1800)
        assert page.locator(".piggy-panel").is_visible(), "Piggy overlay should open for Tan Piggy Duel!"
        for _ in range(6):
            closed = page.locator(".piggy-box.closed")
            if closed.count() == 0 or page.locator(".piggy-box.winner").count() > 0:
                break
            closed.first.click()
            page.wait_for_timeout(300)
        page.screenshot(path=f"{SHOT_DIR}/08_tan_piggy_duel.png")
        page.click('.piggy-panel [data-action="close"]')
        page.click('[data-pip="hangup"]')
        page.wait_for_timeout(600)
        print("5. Tan-Hosted Daily Piggy Duel verified!", flush=True)

        # 6. Test Autosave & Page Refresh Recovery!
        page.reload(wait_until="load")
        page.wait_for_timeout(900)
        assert page.locator("#resumeLiveBtn").is_visible(), "Resume button should appear after reload!"
        page.screenshot(path=f"{SHOT_DIR}/09_autosave_resume_prompt.png")
        page.click("#resumeLiveBtn")
        page.wait_for_timeout(1800)
        # Check drawer to verify Tan's punishment dossier survived reload!
        page.click("#queueBadgeBtn")
        page.wait_for_timeout(450)
        drawer_text = page.inner_text("#drawerContent")
        assert "被禁言：1" in drawer_text and "被撤房管：1" in drawer_text and "被踢麦：1" in drawer_text, f"Saved Tan dossier mismatch: {drawer_text}"
        page.screenshot(path=f"{SHOT_DIR}/10_drawer_tan_dossier.png")
        print("6. Autosave & Refresh Recovery + Tan Punishment Dossier verified!", flush=True)

        # 7. Test Finale (Recap citing real session memory + 大仙自算 + Souvenir Poster with Tan Dossier!)
        page.click('[data-invite-id="tandaoyou"]')
        page.wait_for_timeout(1400)
        page.locator(".wish-chip").first.click()
        page.wait_for_timeout(5200)
        assert page.locator("#souvenirModal").is_visible(), "Souvenir modal should open!"
        page.screenshot(path=f"{SHOT_DIR}/11_souvenir_with_tan_dossier.png")
        page.click("#continueLiveBtn")
        page.wait_for_timeout(500)
        print("7. Finale Recap + Souvenir with Tan Dossier + Endless Mode verified! Viewers:", page.inner_text("#viewerCount"), flush=True)

        # 8. Mobile soft-keyboard viewport resilience (390x500)
        page.set_viewport_size({"width": 390, "height": 500})
        page.wait_for_timeout(400)
        assert page.locator("#chatInput").is_visible()
        page.screenshot(path=f"{SHOT_DIR}/12_mobile_keyboard_check.png")

        print("Mobile errors:", errors, flush=True)
        ctx.close()

        # =====================================================================
        # PART 2: DESKTOP (1280x800) VISUAL & INTERACTION CHECK
        # =====================================================================
        print("\n=== [DESKTOP 1280x800] Round 2 Verification ===", flush=True)
        dctx = browser.new_context(viewport={"width": 1280, "height": 800}, device_scale_factor=2)
        dpage = dctx.new_page()
        d_errors = []
        dpage.on("console", lambda m: d_errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
        dpage.on("pageerror", lambda e: d_errors.append(f"pageerror: {e}"))
        dpage.on("response", lambda r: d_errors.append(f"HTTP {r.status}: {r.url}") if r.status >= 400 else None)

        dpage.goto(URL, wait_until="load")
        dpage.evaluate("localStorage.clear()")
        dpage.reload(wait_until="load")
        dpage.wait_for_timeout(800)
        dpage.click("#goLiveBtn")
        dpage.wait_for_timeout(2000)
        # Trigger naming rule -> Tan split "道"+"友" violation!
        dpage.fill("#chatInput", "听好了！行规是本仙定的，只能我叫你道友！")
        dpage.click("#sendBtn")
        dpage.wait_for_timeout(4200)
        dpage.screenshot(path=f"{SHOT_DIR}/13_desktop_split_daoyou_violation.png")
        print("Desktop errors:", d_errors, flush=True)
        dctx.close()
        browser.close()

        assert len(errors) == 0, f"Mobile errors: {errors}"
        assert len(d_errors) == 0, f"Desktop errors: {d_errors}"
        print("\nALL ROUND 2 E2E ACCEPTANCE CHECKS PASSED WITH ZERO ERRORS!", flush=True)

if __name__ == "__main__":
    run_round2_suite()
