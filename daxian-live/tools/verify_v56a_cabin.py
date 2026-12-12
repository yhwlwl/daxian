#!/usr/bin/env python3
"""
V5.6A Snow-Night Cabin & Runaway Spell End-to-End & Visual Regression Verification Suite.
Tests production build via `npx vite preview` in Headless Chromium with WebGL2 SwiftShader.
"""

import base64
import json
import os
import re
import subprocess
import sys
import time
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

LIVE_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
ARTIFACT_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/66b03c74-74a9-4552-9e0b-99352e3c73c1"
BASELINE_DIR = os.path.join(ARTIFACT_DIR, "scratch", "baseline_ba270d3")
OUT_DIR = os.path.join(ARTIFACT_DIR, "scratch", "e2e_v56a")
os.makedirs(OUT_DIR, exist_ok=True)

EMOJI_RE = re.compile(r"[\U0001F300-\U0001FAFF\u2600-\u27BF]")


def static_checks() -> list[str]:
    issues: list[str] = []
    files = [
        os.path.join(LIVE_ROOT, "src/game/v56aCabinWorld.ts"),
        os.path.join(LIVE_ROOT, "src/game/v56aCabinAssetManifest.ts"),
        os.path.join(LIVE_ROOT, "src/game/v4Act4Cabin.ts"),
    ]
    for p in files:
        with open(p, "r", encoding="utf-8") as f:
            txt = f.read()
        m = EMOJI_RE.findall(txt)
        if m:
            issues.append(f"Emoji found in {os.path.basename(p)}: {m}")
    # Ensure legacy cake game UI is completely removed from v4Act4Cabin.ts
    with open(os.path.join(LIVE_ROOT, "src/game/v4Act4Cabin.ts"), "r", encoding="utf-8") as f:
        act4_txt = f.read()
    for banned in ("act4CakeCanvas", "cake_comedy", "免费一块蛋糕", "草莓蛋糕"):
        if banned in act4_txt:
            issues.append(f"Banned cake UI remnant in v4Act4Cabin.ts: {banned}")
    return issues


def make_save(act: str = "act4_alps_cabin", extra_v4: dict | None = None, blank_talisman: bool = False) -> dict:
    tal_svg = (
        "data:image/svg+xml;utf8,"
        "<svg xmlns='http://www.w3.org/2000/svg' width='160' height='240'>"
        "<rect width='160' height='240' fill='%23f5c84c'/>"
        "<path d='M80 38 L80 202 M44 88 L116 88 M50 138 L110 138' stroke='%23b52b27' stroke-width='8' fill='none'/>"
        "</svg>"
    )
    tal_list = [] if blank_talisman else [{
        "dataUrl": tal_svg,
        "label": "平安发大财",
        "createdAt": int(time.time() * 1000),
        "slappedOnTan": False,
    }]
    v4p = {
        "act": act,
        "act1Step": "done",
        "laLanded": True,
        "laExploredSpots": [],
        "laCluesFound": [],
        "laPiggyFound": True,
        "laReversePiggyDone": True,
        "laTalismanOutcome": "hotdog_sauce",
        "laV54FlightAccidents": {"ketchup": True, "balloon": False},
        "laSunsetActual": "gold",
        "laFerrisDone": True,
        "laLondonCameoDone": True,
        "laDaxianX": 0.8,
        "swissLanded": True,
        "swissMarketSpots": [],
        "swissBargainDone": True,
        "swissSnowglobeDone": True,
        "swissTrackPhase": "departed",
        "swissTrainDone": act != "act3_swiss",
        "swissDaxianX": 0.8,
        "swissV55Stage": "train",
        "swissV55MarketResolved": True,
        "swissV55TalismanMarked": True,
        "swissV55TrainBoarded": True,
        "swissV55TrainPhase": "cabin_handoff",
        "swissV55PigPresent": True,
        "swissV55LondonTicketAcquired": True,
        "cabinDoorOpened": False,
        "cabinFireplaceLit": False,
        "cabinExploredSpots": [],
        "cabinPlacementsDone": False,
        "cabinCallbacksDone": False,
        "cabinAwardsDone": False,
        "cabinCakeDone": False,
    }
    if extra_v4:
        v4p.update(extra_v4)

    return {
        "version": 4,
        "savedAt": int(time.time() * 1000),
        "windowScene": "snow",
        "signMode": 0,
        "finaleCakeActive": False,
        "cakeCut": False,
        "treeTilted": False,
        "completedCallers": [],
        "regularPoolIds": [],
        "waitingQueue": [],
        "activeCaller": None,
        "activePiggy": None,
        "pausedPiggy": None,
        "journey": {"active": True, "route": ["la", "london", "swiss_town", "alps"], "stepIndex": 3, "interactedStops": [], "postcards": [], "completed": False},
        "v4Progress": v4p,
        "stats": {
            "startedAt": int(time.time() * 1000),
            "phase": "act9_journey",
            "heat": 88,
            "viewers": 1820,
            "peakViewers": 1820,
            "likes": 620,
            "rocketsReceived": 1,
            "talismansDrawn": 0 if blank_talisman else 1,
            "sticksShaken": 1,
            "callersHandled": 3,
            "redPiggyAvoidedFiveTimes": True,
            "lemonPiggyHit": False,
            "rainStopped": True,
            "weatherPrediction": None,
            "ruleEnforced": True,
            "titles": [],
            "latestTalismanUrl": None if blank_talisman else tal_svg,
            "chosenWishCity": None,
            "finaleChapter": {"unlocked": True, "selfDivinationDone": True, "journeyCompleted": False, "signedOff": False, "selectedDestination": None, "selectedScene": None, "readyForFutureChapters": True},
        },
        "tan": {"isMod": True, "mutedUntil": 0, "sealedTalismanUrl": None, "sealedUntil": 0, "violations": 0, "muteCount": 0, "demoteCount": 0, "kickCount": 0, "talismanSealCount": 0, "forgiveCount": 0, "confiscatedCoins": 0, "giftsSentCount": 1, "honorificLevel": 1, "customRules": [], "activeViolation": None, "memory": {"daxianHits": 2, "daxianMisses": 0, "consecutiveHits": 2, "consecutiveMisses": 0, "piggyHistory": [], "signFlips": 0, "lastSignMode": 0, "classicMoments": [], "tanChallengesIssued": 0, "tanOutsmartedCount": 0}},
        "chronicle": {
            "drawnTalismans": tal_list,
            "callerRecords": [],
            "piggyRecords": [],
            "rulesCreated": [],
            "tanActions": [],
            "propChainEvents": [],
            "journeySouvenirs": [],
            "classicMoments": [],
            "easter0617Found": False,
            "treeFixedCount": 0,
            "cakeSlicesShared": 0,
            "vulgarCoins": 100,
            "laTalismanOutcome": "hotdog_sauce",
            "swissTalismanMarked": True,
            "swissPigReunited": True,
        },
        "recentChats": [],
        "flags": {
            "act1ShookStick": True, "act2FirstCallDone": True, "act3SkepticDone": True,
            "act4TanExposed": True, "act5PiggyDone": True, "act6BickerDone": True,
            "act6RuleStormDone": True, "act7TalismanDone": True, "act7SnowDone": True,
            "act8FinaleUnlocked": True, "rocketHitTreeFired": False, "piggyDumplingFired": False,
            "feeStormFired": False, "talismanDoubtFired": False, "snowPromptFired": False,
            "tanBlindQueued": False, "tanPiggyQueued": False, "tanFinaleQueued": False,
        },
    }


def make_storyboard(paths: list[str], out_path: str, cols: int = 4) -> None:
    imgs = [(os.path.basename(p), Image.open(p).convert("RGB")) for p in paths if os.path.isfile(p)]
    if not imgs:
        return
    tw, th = 280, 560
    rows = (len(imgs) + cols - 1) // cols
    board = Image.new("RGB", (cols * tw + 24, rows * th + 24), (15, 21, 32))
    draw = ImageDraw.Draw(board)
    for idx, (name, im) in enumerate(imgs):
        im.thumbnail((tw - 14, th - 30), Image.Resampling.LANCZOS)
        r, c = idx // cols, idx % cols
        ox = 12 + c * tw + (tw - im.width) // 2
        oy = 12 + r * th
        board.paste(im, (ox, oy))
        draw.text((16 + c * tw, oy + im.height + 4), name, fill=(255, 224, 152))
    board.save(out_path)


def make_regression_compare(pairs: list[tuple[str, str, str]], out_path: str) -> None:
    valid = [(lbl, b, a) for lbl, b, a in pairs if os.path.isfile(b) and os.path.isfile(a)]
    if not valid:
        return
    tw, th = 260, 540
    board = Image.new("RGB", (len(valid) * tw + 24, 2 * th + 48), (12, 18, 28))
    draw = ImageDraw.Draw(board)
    for idx, (lbl, b_path, a_path) in enumerate(valid):
        x = 12 + idx * tw
        imb = Image.open(b_path).convert("RGB")
        imb.thumbnail((tw - 12, th - 26), Image.Resampling.LANCZOS)
        board.paste(imb, (x, 20))
        draw.text((x + 6, 4), f"BASE: {lbl}", fill=(160, 210, 255))

        ima = Image.open(a_path).convert("RGB")
        ima.thumbnail((tw - 12, th - 26), Image.Resampling.LANCZOS)
        board.paste(ima, (x, th + 36))
        draw.text((x + 6, th + 20), f"V5.6A: {lbl}", fill=(255, 224, 148))
    board.save(out_path)


def main():
    report: dict = {"staticIssues": static_checks(), "checks": {}, "errors": [], "shots": []}
    assert not report["staticIssues"], f"Static checks failed: {report['staticIssues']}"

    srv = subprocess.Popen(
        ["npx", "vite", "preview", "--host", "127.0.0.1", "--port", "4182", "--strictPort"],
        cwd=LIVE_ROOT,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    time.sleep(2.2)

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)

            # ==================== 1. FULL MAINLINE PLAYTHROUGH (390x844 MOBILE) ====================
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
            page = ctx.new_page()

            def snap(name: str) -> str:
                print(f"[SNAP] {name}", flush=True)
                out_p = os.path.join(OUT_DIR, name)
                page.screenshot(path=out_p, timeout=15000)
                report["shots"].append(name)
                return out_p

            def get_state() -> dict:
                return page.evaluate("() => window.__v56aCabin ? window.__v56aCabin.getDebugState() : null")

            def get_coords() -> dict:
                return page.evaluate("() => window.__v56aCabin ? window.__v56aCabin.getInteractionCoords() : null")

            def wait_stage(target: str, timeout_s: float = 24.0) -> dict:
                print(f"[WAIT] stage={target}", flush=True)
                t0 = time.time()
                while time.time() - t0 < timeout_s:
                    st = get_state()
                    if st and st.get("stage") == target:
                        print(f"[STAGE OK] {target} -> {st}", flush=True)
                        return st
                    page.wait_for_timeout(150)
                raise AssertionError(f"Timeout waiting for stage={target}, last={get_state()}")

            page.on("pageerror", lambda e: report["errors"].append(f"pageerror: {e}"))
            page.on("console", lambda m: report["errors"].append(f"console.error: {m.text}") if m.type == "error" else None)

            # Start from Act 3 Snow Train cabin_handoff to verify REAL Act 3 -> Act 4 transition!
            page.goto("http://127.0.0.1:4182", wait_until="networkidle")
            save_train = make_save("act3_swiss")
            page.evaluate("(s) => localStorage.setItem('daxian_2026_live_save_v4', JSON.stringify(s))", save_train)
            page.reload(wait_until="networkidle")
            page.locator("#resumeLiveBtn").click()
            # V5.6B: complete a real match before the cabin; either outcome is valid.
            page.wait_for_selector("#difficulty", timeout=20000)
            page.locator("#difficulty").select_option("easy")
            page.locator("#opt0").click()
            deadline = time.monotonic() + 210
            while not page.locator("#opt0").is_visible() and time.monotonic() < deadline:
                page.locator("#attack").click()
                page.wait_for_timeout(530)
            assert "回木屋" in page.locator("#opt0").inner_text()
            page.locator("#opt0").click()
            page.wait_for_selector(".v56a-act4-root", timeout=15000)
            report["checks"]["T00_act3_to_act4_handoff"] = "PASS"

            # T01: Exterior snow arrival -> cold cabin entry -> cabin_fire
            page.wait_for_timeout(600)
            snap("01_arrival_exterior.png")
            page.wait_for_timeout(3800)
            snap("02_cabin_cold_arrival.png")
            st_fire = wait_stage("cabin_fire", 20.0)
            assert st_fire["fireLight"] < 0.1, f"Expected cold unlit cabin, got {st_fire}"
            report["checks"]["T01_arrival_cold_cabin"] = "PASS"

            # T02: Click fireplace -> warm glow -> cabin_explore
            coords = get_coords()
            page.mouse.click(coords["fireplace"]["x"], coords["fireplace"]["y"])
            wait_stage("cabin_explore", 18.0)
            page.wait_for_timeout(900)
            snap("03_cabin_warm_explore.png")
            st_exp = get_state()
            assert st_exp["fireLight"] > 0.85, f"Expected warm lit cabin, got {st_exp}"
            report["checks"]["T02_fireplace_warm_spread"] = "PASS"

            # T03: Optional cozy interactions (window frost wipe, fireplace poke, piggy roll) -> stay in explore!
            coords = get_coords()
            wx, wy = coords["window"]["x"], coords["window"]["y"]
            page.mouse.move(wx - 45, wy)
            page.mouse.down()
            page.mouse.move(wx + 45, wy - 18, steps=8)
            page.mouse.up()
            page.mouse.click(coords["piggy"]["x"], coords["piggy"]["y"])
            page.wait_for_timeout(400)
            assert get_state()["stage"] == "cabin_explore", "Optional interactions should not force leave explore"
            report["checks"]["T03_free_explore_optional"] = "PASS"

            # Trigger mainline: tap talisman -> talisman_anomaly -> draw_spell
            page.wait_for_timeout(1200)
            coords = get_coords()
            page.mouse.click(coords["talisman"]["x"], coords["talisman"]["y"])
            wait_stage("talisman_anomaly", 20.0)
            page.wait_for_timeout(1800)
            snap("04_talisman_anomaly.png")
            wait_stage("draw_spell", 20.0)
            page.wait_for_timeout(300)
            snap("05_d1_draw_spell_ready.png")

            # T04: D1 Free spell drawing (real curved stroke)
            coords = get_coords()
            tx, ty = coords["talisman"]["x"], coords["talisman"]["y"]
            page.mouse.move(tx - 58, ty - 24)
            page.mouse.down()
            page.mouse.move(tx, ty - 54, steps=5)
            page.mouse.move(tx + 56, ty + 18, steps=6)
            page.mouse.up()
            page.wait_for_timeout(950)
            snap("06_d1_after_cast_deadpan.png")
            wait_stage("stabilize_talisman", 18.0)
            report["checks"]["T04_d1_free_draw"] = "PASS"

            # T05: D2 Hold spinning talisman -> Penguin lifts off!
            page.wait_for_timeout(350)
            coords = get_coords()
            tx, ty = coords["talisman"]["x"], coords["talisman"]["y"]
            page.mouse.move(tx, ty)
            page.mouse.down()
            page.wait_for_timeout(950)
            page.mouse.up()
            page.wait_for_timeout(1200)
            snap("07_d2_penguin_liftoff.png")
            st_d3 = wait_stage("rescue_penguin", 18.0)
            assert st_d3["penguinAir"] is True, f"Penguin must be airborne in D3: {st_d3}"
            report["checks"]["T05_d2_stabilize_penguin_fly"] = "PASS"

            # T06: D3 Rescue Penguin comedy attempts (poke Piggy, drag Penguin down -> bounce, then drag Talisman to Penguin!)
            coords = get_coords()
            page.mouse.click(coords["piggy"]["x"], coords["piggy"]["y"])
            page.wait_for_timeout(250)
            px, py = coords["penguin"]["x"], coords["penguin"]["y"]
            page.mouse.move(px, py)
            page.mouse.down()
            page.mouse.move(px, py + 115, steps=8)
            page.mouse.up()
            page.wait_for_timeout(450)
            st_bounce = get_state()
            assert st_bounce["d3BounceUsed"] is True and st_bounce["d3Rescued"] is False, f"Expected 1-time bounce: {st_bounce}"
            snap("08_d3_penguin_bounce_comedy.png")
            coords = get_coords()
            tx, ty = coords["talisman"]["x"], coords["talisman"]["y"]
            px, py = coords["penguin"]["x"], coords["penguin"]["y"]
            page.mouse.move(tx, ty)
            page.mouse.down()
            page.mouse.move(px, py, steps=10)
            page.mouse.up()
            page.wait_for_timeout(1350)
            st_float = get_state()
            assert st_float["d3Rescued"] is True and st_float["penguinAir"] is False, f"Penguin must land: {st_float}"
            assert st_float["floatingCount"] >= 5, f"Expected floating props + piggy cushion: {st_float}"
            snap("09_d3_room_weightless_piggy_float.png")
            report["checks"]["T06_d3_rescue_attempts_and_weightless"] = "PASS"

            # T07: D4 Penguin discovers starlight -> swipe stardust rightward to balcony door -> props settle!
            wait_stage("guide_starlight", 18.0)
            page.wait_for_function("() => window.__v56aCabin && window.__v56aCabin.getDebugState().stageAge >= 1.2", timeout=12000)
            snap("10_d4_penguin_points_stars.png")
            page.wait_for_function("() => window.__v56aCabin && window.__v56aCabin.getDebugState().stageAge >= 1.8", timeout=12000)
            coords = get_coords()
            tx, ty = coords["talisman"]["x"], coords["talisman"]["y"]
            dx, dy = min(375, coords["balconyDoor"]["x"]), coords["balconyDoor"]["y"]
            page.mouse.move(tx, ty)
            page.mouse.down()
            page.mouse.move(dx, dy, steps=12)
            page.mouse.up()
            st_door = wait_stage("balcony_door", 18.0)
            assert st_door["floatingCount"] == 0, f"All props must settle after D4: {st_door}"
            snap("11_e1_balcony_door.png")
            report["checks"]["T07_d4_guide_starlight_settle"] = "PASS"

            # E1-E5: Balcony door -> Balcony walk-out -> Touch Talisman -> Stardust dissolve
            coords = get_coords()
            page.mouse.click(min(375, coords["balconyDoor"]["x"]), coords["balconyDoor"]["y"])
            wait_stage("balcony_talisman", 18.0)
            page.wait_for_function("() => window.__v56aCabin && window.__v56aCabin.getDebugState().e4TouchArmed === true", timeout=15000)
            snap("12_e4_balcony_talisman.png")
            coords = get_coords()
            page.mouse.click(coords["balconyTalisman"]["x"], coords["balconyTalisman"]["y"])
            wait_stage("talisman_dissolve", 20.0)
            page.wait_for_timeout(1100)
            snap("13_e5_talisman_stardust_dissolve.png")
            page.wait_for_selector(".v4-act5-overlay", timeout=15000)
            ctx.close()

            # ==================== 2. DIRECT-SUCCESS RESCUE + LEGACY MIGRATION + BLANK TALISMAN ====================
            def open_with_save(save_obj, url="http://127.0.0.1:4182"):
                c_tmp = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1)
                p_tmp = c_tmp.new_page()
                p_tmp.on("pageerror", lambda e: report["errors"].append(f"aux pageerror: {e}"))
                p_tmp.add_init_script(f"localStorage.setItem('daxian_2026_live_save_v4', {json.dumps(json.dumps(save_obj))});")
                p_tmp.goto(url, wait_until="networkidle")
                p_tmp.locator("#resumeLiveBtn").click()
                return c_tmp, p_tmp

            # T09: Direct success in D3 without failing first (tap talisman -> tap penguin equivalent input + rapid multi-click safety!)
            save_d3 = make_save("act4_alps_cabin", {"cabinFireplaceLit": True, "cabinV56aStage": "rescue_penguin"})
            ctx2, page2 = open_with_save(save_d3)
            page2.wait_for_selector(".v56a-act4-root", timeout=8000)
            page2.wait_for_timeout(450)
            c2 = page2.evaluate("() => window.__v56aCabin.getInteractionCoords()")
            page2.mouse.click(c2["talisman"]["x"], c2["talisman"]["y"])
            page2.wait_for_timeout(120)
            # Rapid double-click on penguin to verify idempotency (no double trigger / error)
            page2.mouse.click(c2["penguin"]["x"], c2["penguin"]["y"])
            page2.mouse.click(c2["penguin"]["x"], c2["penguin"]["y"])
            page2.wait_for_timeout(500)
            st2 = page2.evaluate("() => window.__v56aCabin.getDebugState()")
            assert st2["d3Rescued"] is True and st2["d3BounceUsed"] is False, f"Direct rescue failed: {st2}"
            report["checks"]["T09_d3_direct_success_and_idempotency"] = "PASS"
            ctx2.close()

            # T10a: Legacy cake save migration (cabinCallbacksDone=True, cabinCakeDone=False -> cabin_explore!)
            save_legacy_cake = make_save("act4_alps_cabin", {
                "cabinDoorOpened": True,
                "cabinFireplaceLit": True,
                "cabinCallbacksDone": True,
                "cabinCakeDone": False,
            })
            ctx_l1, p_l1 = open_with_save(save_legacy_cake)
            p_l1.wait_for_selector(".v56a-act4-root", timeout=8000)
            p_l1.wait_for_timeout(350)
            st_leg1 = p_l1.evaluate("() => window.__v56aCabin.getDebugState()")
            assert st_leg1["stage"] == "cabin_explore", f"Legacy cake save should map to cabin_explore: {st_leg1}"
            ctx_l1.close()

            # T10b: Legacy post-cake save (cabinCakeDone=True -> balcony_door!)
            save_legacy_post = make_save("act4_alps_cabin", {
                "cabinDoorOpened": True,
                "cabinFireplaceLit": True,
                "cabinCallbacksDone": True,
                "cabinCakeDone": True,
            })
            ctx_l2, p_l2 = open_with_save(save_legacy_post)
            p_l2.wait_for_selector(".v56a-act4-root", timeout=8000)
            p_l2.wait_for_timeout(350)
            st_leg2 = p_l2.evaluate("() => window.__v56aCabin.getDebugState()")
            assert st_leg2["stage"] == "balcony_door", f"Legacy post-cake save should map to balcony_door: {st_leg2}"
            ctx_l2.close()

            # T10c: Blank talisman (talismansDrawn=0) renders cleanly on balcony without error!
            save_blank_tal = make_save(
                "act4_alps_cabin",
                {"cabinFireplaceLit": True, "cabinV56aStage": "balcony_talisman"},
                blank_talisman=True,
            )
            ctx_bt, p_bt = open_with_save(save_blank_tal)
            p_bt.wait_for_selector(".v56a-act4-root", timeout=8000)
            p_bt.wait_for_function("() => window.__v56aCabin && window.__v56aCabin.getDebugState().e4TouchArmed === true", timeout=10000)
            ctx_bt.close()

            # T10d: Completed Act 7 save must NEVER be reset!
            save_done = make_save("act7_signoff", {"cabinCakeDone": True})
            ctx_l3, p_l3 = open_with_save(save_done)
            p_l3.wait_for_selector(".v4-act7-overlay", timeout=8000)
            ctx_l3.close()
            report["checks"]["T10_legacy_cake_blank_talisman_and_act7_compat"] = "PASS"

            # ==================== 3. LANDSCAPE (844x390) + SILENT MODE (?v56aSilent=1) ====================
            ctx3 = browser.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=2)
            page3 = ctx3.new_page()
            page3.on("pageerror", lambda e: report["errors"].append(f"ctx3 pageerror: {e}"))
            save_land = make_save("act4_alps_cabin", {"cabinFireplaceLit": True, "cabinV56aStage": "rescue_penguin"})
            page3.add_init_script(f"localStorage.setItem('daxian_2026_live_save_v4', {json.dumps(json.dumps(save_land))});")
            page3.goto("http://127.0.0.1:4182/?v56aSilent=1", wait_until="networkidle")
            page3.locator("#resumeLiveBtn").click()
            page3.wait_for_selector(".v56a-act4-root.is-silent-qa", timeout=8000)
            page3.wait_for_timeout(650)
            page3.screenshot(path=os.path.join(OUT_DIR, "19_landscape_silent_d3.png"))
            report["checks"]["T11_landscape_and_silent_mode"] = "PASS"
            ctx3.close()
            browser.close()

            # ==================== 4. WEBGL2 BALCONY -> EXISTING GALAXY -> TREE -> GIFT -> ACT 6 REGRESSION ====================
            print("[WEBGL] Launching SwiftShader for Act 5-6 regression pass...", flush=True)
            browser_gl = p.chromium.launch(
                headless=True,
                args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"],
            )
            ctx_gl = browser_gl.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1)
            page_gl = ctx_gl.new_page()
            cdp_gl = ctx_gl.new_cdp_session(page_gl)

            def snap_gl(name: str) -> str:
                print(f"[SNAP GL] {name}", flush=True)
                out_p = os.path.join(OUT_DIR, name)
                res = cdp_gl.send("Page.captureScreenshot", {"format": "png"})
                with open(out_p, "wb") as f:
                    f.write(base64.b64decode(res["data"]))
                report["shots"].append(name)
                return out_p

            page_gl.on("pageerror", lambda e: report["errors"].append(f"gl pageerror: {e}"))
            save_bal = make_save("act4_alps_cabin", {"cabinFireplaceLit": True, "cabinV56aStage": "balcony_talisman"})
            page_gl.add_init_script(f"localStorage.setItem('daxian_2026_live_save_v4', {json.dumps(json.dumps(save_bal))});")
            page_gl.goto("http://127.0.0.1:4182", wait_until="networkidle")
            page_gl.locator("#resumeLiveBtn").click()
            page_gl.wait_for_selector(".v56a-act4-root", timeout=10000)
            page_gl.wait_for_function("() => window.__v56aCabin && window.__v56aCabin.getDebugState().e4TouchArmed === true", timeout=20000)
            bt = page_gl.evaluate("() => window.__v56aCabin.getInteractionCoords().balconyTalisman")
            page_gl.mouse.click(bt["x"], bt["y"])
            page_gl.wait_for_function("() => !window.__v56aCabin || window.__v56aCabin.getDebugState().stage === 'talisman_dissolve'", timeout=10000)
            page_gl.wait_for_function("() => Boolean(document.querySelector('.v4-act5-overlay'))", timeout=35000)
            page_gl.wait_for_timeout(1600)
            snap_gl("14_post_act5_galaxy.png")
            page_gl.mouse.move(195, 360)
            page_gl.mouse.down()
            page_gl.mouse.move(285, 315, steps=8)
            page_gl.mouse.up()
            page_gl.locator("#a5NextConstellationBtn").click(timeout=15000)
            page_gl.wait_for_timeout(1200)
            page_gl.locator("#a5AutoConnectBtn").click(timeout=15000)
            page_gl.wait_for_timeout(1200)
            snap_gl("15_post_act5_constellation.png")
            page_gl.locator("#a5NextTreeBtn").click(timeout=15000)
            page_gl.wait_for_timeout(2200)
            snap_gl("16_post_act5_tree.png")
            page_gl.locator("#a5NextGiftBtn").click(timeout=15000)
            page_gl.wait_for_timeout(1800)
            snap_gl("17_post_act5_gift.png")
            page_gl.locator("#a5OpenGiftBtn").click(timeout=15000)
            page_gl.wait_for_timeout(2400)
            page_gl.locator("#a5EnterAct6Btn").click(timeout=15000)
            page_gl.wait_for_function("() => Boolean(document.querySelector('.v4-act6-overlay'))", timeout=15000)
            page_gl.wait_for_timeout(1200)
            snap_gl("18_post_act6_bloom.png")
            report["checks"]["T08_balcony_to_existing_galaxy_and_act6"] = "PASS"
            ctx_gl.close()
            browser_gl.close()

        # Build visual evidence sheets
        storyboard_shots = [
            os.path.join(OUT_DIR, n)
            for n in [
                "02_cabin_cold_arrival.png",
                "03_cabin_warm_explore.png",
                "04_talisman_anomaly.png",
                "06_d1_after_cast_deadpan.png",
                "07_d2_penguin_liftoff.png",
                "08_d3_penguin_bounce_comedy.png",
                "09_d3_room_weightless_piggy_float.png",
                "10_d4_penguin_points_stars.png",
                "11_e1_balcony_door.png",
                "12_e4_balcony_talisman.png",
                "13_e5_talisman_stardust_dissolve.png",
                "14_post_act5_galaxy.png",
            ]
        ]
        make_storyboard(storyboard_shots, os.path.join(OUT_DIR, "v56a_storyboard.png"), cols=4)

        make_regression_compare(
            [
                ("Galaxy", os.path.join(BASELINE_DIR, "02_act5_galaxy.png"), os.path.join(OUT_DIR, "14_post_act5_galaxy.png")),
                ("Constellation", os.path.join(BASELINE_DIR, "03_act5_constellation.png"), os.path.join(OUT_DIR, "15_post_act5_constellation.png")),
                ("Tree", os.path.join(BASELINE_DIR, "04_act5_tree.png"), os.path.join(OUT_DIR, "16_post_act5_tree.png")),
                ("GiftBox", os.path.join(BASELINE_DIR, "05_act5_gift.png"), os.path.join(OUT_DIR, "17_post_act5_gift.png")),
                ("Act6Bloom", os.path.join(BASELINE_DIR, "07_act6_bloom.png"), os.path.join(OUT_DIR, "18_post_act6_bloom.png")),
            ],
            os.path.join(OUT_DIR, "regression_compare.png"),
        )
    finally:
        srv.terminate()
        srv.wait(timeout=5)

    with open(os.path.join(OUT_DIR, "v56a_e2e_report.json"), "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)

    print(json.dumps(report, ensure_ascii=False, indent=2))
    assert not report["errors"], f"Runtime errors detected: {report['errors']}"


if __name__ == "__main__":
    main()
