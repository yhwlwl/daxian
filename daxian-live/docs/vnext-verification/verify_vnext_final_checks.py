import functools
import json
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

DIST = Path("/home/antigravity/yhwlwl/daxian/daxian-live/dist").resolve()
OUT = Path(
    "./shots"
)
OUT.mkdir(parents=True, exist_ok=True)
SAVE_KEY = "daxian_2026_live_save_v4"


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
    page.on("console", lambda m: rec["errors"].append(f"console.error: {m.text}") if m.type == "error" else None)
    page.on("pageerror", lambda e: rec["errors"].append(f"pageerror: {e}"))
    page.on("response", lambda r: rec["http_fail"].append(f"{r.status} {r.url}") if r.status >= 400 else None)
    page.on("request", lambda req: rec["api_chat"].append(req.url) if "/api/chat" in req.url else None)
    return rec


def click_if_visible(page, selector, wait_ms=450):
    loc = page.locator(selector).first
    if loc.count() > 0 and loc.is_visible():
        loc.click()
        page.wait_for_timeout(wait_ms)
        return True
    return False


def send_chat(page, text):
    page.fill("#chatInput", text)
    page.click("#sendBtn")
    page.wait_for_timeout(750)


def open_queue_accept(page, caller_id):
    page.click("#queueBadgeBtn")
    page.wait_for_timeout(320)
    btn = page.locator(f'[data-accept-id="{caller_id}"], [data-invite-id="{caller_id}"]').first
    if btn.count() == 0:
        page.click("#closeDrawerBtn")
        return False
    btn.click()
    page.wait_for_timeout(600)
    return True


def make_base_save(all_prereqs=True, v4_act="studio", journey_active=False):
    return {
        "version": 4,
        "savedAt": 1797660000000,
        "windowScene": "snow" if all_prereqs else "rain",
        "signMode": 1,
        "finaleCakeActive": False,
        "cakeCut": False,
        "treeTilted": False,
        "completedCallers": (
            ["fish", "skeptic", "tan_blind_test", "bicker"] if all_prereqs else []
        ),
        "regularPoolIds": ["worker", "traveler", "veteran", "gift_box", "choice_divine", "reverse_quiz"],
        "waitingQueue": [],
        "activeCaller": None,
        "activePiggy": None,
        "pausedPiggy": None,
        "recentChats": [],
        "stats": {
            "viewers": 12400,
            "peakViewers": 15600,
            "likes": 4300,
            "heat": 90,
            "callersHandled": 8 if all_prereqs else 2,
            "talismansDrawn": 1 if all_prereqs else 0,
            "sticksShaken": 2,
            "rocketsReceived": 1,
            "signFlips": 1,
            "titles": ["真算准了", "唤雪宗师"] if all_prereqs else [],
            "rainStopped": all_prereqs,
            "weatherPrediction": "stop_to_snow" if all_prereqs else None,
            "redPiggyAvoidedFiveTimes": False,
            "lemonPiggyHit": all_prereqs,
            "latestTalismanUrl": None,
            "phase": "act8_self_divine" if all_prereqs else "act2_first_call",
            "finaleChapter": {
                "unlocked": all_prereqs,
                "journeyCompleted": False,
                "signedOff": False,
                "permanentWorldUnlocked": False,
            },
        },
        "flags": {
            "act1ShookStick": True,
            "act2FirstCallDone": all_prereqs,
            "act3SkepticDone": all_prereqs,
            "act4TanExposed": all_prereqs,
            "act5RedPiggyDone": all_prereqs,
            "act5LemonPiggyDone": all_prereqs,
            "act5PiggyDone": all_prereqs,
            "reversePiggyDone": all_prereqs,
            "act6BickerDone": all_prereqs,
            "act6RuleStormDone": all_prereqs,
            "act7TalismanDone": all_prereqs,
            "act7SnowDone": all_prereqs,
            "rocketHitTreeFired": False,
            "piggyDumplingFired": False,
            "feeStormFired": False,
            "talismanDoubtFired": all_prereqs,
            "snowPromptFired": all_prereqs,
            "tanBlindQueued": all_prereqs,
            "tanPiggyQueued": all_prereqs,
            "tanFinaleQueued": all_prereqs,
        },
        "tan": {
            "isMod": True,
            "mutedUntil": 0,
            "sealedTalismanUrl": None,
            "sealedUntil": 0,
            "violations": 2 if all_prereqs else 0,
            "muteCount": 1 if all_prereqs else 0,
            "demoteCount": 0,
            "kickCount": 0,
            "talismanSealCount": 1 if all_prereqs else 0,
            "forgiveCount": 1 if all_prereqs else 0,
            "confiscatedCoins": 888 if all_prereqs else 0,
            "giftsSentCount": 3 if all_prereqs else 0,
            "honorificLevel": 1 if all_prereqs else 0,
            "customRules": ["不许再提小红猪黑历史"] if all_prereqs else [],
            "activeViolation": None,
            "memory": {
                "daxianHits": 3 if all_prereqs else 0,
                "daxianMisses": 1 if all_prereqs else 0,
                "consecutiveHits": 1 if all_prereqs else 0,
                "consecutiveMisses": 0,
                "piggyHistory": [{"target": "小红猪", "misses": 1, "avoidedFive": False}] if all_prereqs else [],
                "signFlips": 1,
                "lastSignMode": 1,
                "classicMoments": ["把窗外圣诞夜的雨喊停转雪", "把谭道友禁言了 1 回"] if all_prereqs else [],
                "tanChallengesIssued": 1 if all_prereqs else 0,
                "tanOutsmartedCount": 1 if all_prereqs else 0,
            },
        },
        "chronicle": {
            "callerRecords": [
                {"callerId": "fish", "name": "小鱼干不加辣", "outcome": "hit", "summary": "隔屏盲猜小鱼干命中", "timestamp": 1797650000000},
                {"callerId": "skeptic", "name": "物理系阿哲", "outcome": "miss", "summary": "保温杯猜「热红酒」，开盖是「冰美式」", "timestamp": 1797650100000},
                {"callerId": "tan_blind_test", "name": "谭道友", "outcome": "hit", "summary": "盲猜谭道友命中 2/3 项", "timestamp": 1797650200000},
                {"callerId": "bicker", "name": "熬夜冠军小王", "outcome": "hit", "summary": "橘子失踪案断出真凶", "timestamp": 1797650300000},
            ] if all_prereqs else [],
            "piggyRecords": [{"target": "小红猪", "misses": 1, "avoidedFive": False, "timestamp": 1797650250000}] if all_prereqs else [],
            "reversePiggyRecords": [{"target": "小红猪", "hiddenIndex": 2, "tanTries": 3, "tanWon": False, "timestamp": 1797650280000}] if all_prereqs else [],
            "tanActions": [],
            "rulesCreated": ["不许再提小红猪黑历史"] if all_prereqs else [],
            "talismans": [],
            "souvenirs": [],
            "classicMoments": ["把窗外圣诞夜的雨喊停转雪", "把谭道友禁言了 1 回"] if all_prereqs else [],
            "propChainEvents": ["rain_stopped", "piggy_sealed"] if all_prereqs else [],
            "laTalismanOutcome": "none",
            "cabinCakeOutcome": "none",
            "cabinPlacements": [],
            "annualAwards": [],
            "cabinSlicesShared": 0,
            "callbacksDone": [],
            "callerHighlightLines": [],
        },
        "journey": {
            "active": journey_active,
            "route": ["la", "london", "swiss_town", "alps"],
            "stepIndex": 0,
            "interactedStops": [],
            "completed": False,
        },
        "v4Progress": {
            "act": v4_act,
            "act1Step": "self_divine",
            "laLanded": True,
            "laExploredSpots": [],
            "laCluesFound": [],
            "laPiggyFound": False,
            "laReversePiggyDone": False,
            "laFerrisDone": False,
            "laLondonCameoDone": False,
            "laDaxianX": 0.2,
            "swissLanded": True,
            "swissMarketSpots": [],
            "swissBargainDone": False,
            "swissSnowglobeDone": False,
            "swissTrackPhase": "dispatch_crew",
            "swissTrainDone": False,
            "swissDaxianX": 0.42,
            "cabinDoorOpened": True,
            "cabinFireplaceLit": True,
            "cabinExploredSpots": [],
            "cabinPlacementsDone": False,
            "cabinCallbacksDone": False,
            "cabinAwardsDone": False,
            "cabinCakeDone": False,
        },
        "pendingCallbacks": [],
        "firedCallbackIds": [],
    }


def main():
    handler = functools.partial(SubpathHandler, directory=str(DIST))
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{port}"

    report = {}

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, executable_path="/usr/bin/google-chrome")
        try:
            # 1. Polished Bicker Dual-Cam UI shot + Skeptic shot + waitingQueue side quests check
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
            page = ctx.new_page()
            rec_1 = attach_monitors(page)
            page.goto(base + "/daxian-live-preview/", wait_until="networkidle")
            bicker_save = make_base_save(all_prereqs=False)
            bicker_save["flags"]["act5PiggyDone"] = True
            bicker_save["flags"]["act5RedPiggyDone"] = True
            bicker_save["flags"]["act5LemonPiggyDone"] = True
            bicker_save["flags"]["act2FirstCallDone"] = True
            bicker_save["flags"]["act3SkepticDone"] = True
            bicker_save["flags"]["act4TanExposed"] = True
            bicker_save["waitingQueue"] = [
                {"id": "bicker", "name": "熬夜冠军小王", "tag": "宿舍橘子案", "teaser": "最后一只圣诞橘子没了", "priority": 3},
                {"id": "gift_box", "name": "拆礼物犹豫症·阿琳", "tag": "奇怪礼物盲猜", "teaser": "奇怪礼盒晃起来怪怪的", "priority": 7},
                {"id": "choice_divine", "name": "纠结星人小周", "tag": "二选一占卜", "teaser": "今晚有两个安排纠结死了", "priority": 8},
                {"id": "reverse_quiz", "name": "脑洞观众大白", "tag": "反向猜大仙", "teaser": "换大仙藏一样法宝", "priority": 9},
            ]
            page.evaluate(f"(raw) => localStorage.setItem('{SAVE_KEY}', raw)", json.dumps(bicker_save))
            page.reload(wait_until="networkidle")
            page.wait_for_timeout(400)
            page.click("#resumeLiveBtn")
            page.wait_for_timeout(650)

            # Accept bicker -> probe trash & roommate -> verify raised Roommate inset + desk labels!
            b_ok = open_queue_accept(page, "bicker")
            click_if_visible(page, 'button[data-ctx-say*="垃圾桶"]', 650)
            click_if_visible(page, 'button[data-ctx-say*="室友"]', 750)
            bicker_pills = page.locator(".cdc-speaker-pill").count()
            page.screenshot(path=str(OUT / "10b_bicker_dualcam_fixed.png"))
            send_chat(page, "我猜是窗台野猫偷吃的")
            page.wait_for_timeout(700)
            click_if_visible(page, '[data-ctx-reveal="1"]', 650)
            click_if_visible(page, '[data-ctx-hangup="1"]', 500) or click_if_visible(page, '[data-pip="hangup"]', 500)

            # Accept & play gift_box
            g_ok = open_queue_accept(page, "gift_box")
            click_if_visible(page, 'button[data-ctx-say*="晃一晃"]', 650)
            send_chat(page, "我猜是毛绒招财猫热水袋")
            page.wait_for_timeout(650)
            click_if_visible(page, '[data-ctx-reveal="1"]', 650)
            click_if_visible(page, '[data-ctx-hangup="1"]', 500) or click_if_visible(page, '[data-pip="hangup"]', 500)

            # Accept & play choice_divine
            c_ok = open_queue_accept(page, "choice_divine")
            click_if_visible(page, '[data-ctx-say]', 650)
            click_if_visible(page, '[data-ctx-hangup="1"]', 500) or click_if_visible(page, '[data-pip="hangup"]', 500)

            # Accept & play reverse_quiz
            r_ok = open_queue_accept(page, "reverse_quiz")
            click_if_visible(page, 'button[data-ctx-say*="我藏的是"]', 650)
            click_if_visible(page, 'button[data-ctx-say*="不能吃"]', 650)
            click_if_visible(page, 'button[data-ctx-say*="直接猜"]', 650)
            page.screenshot(path=str(OUT / "23_side_reverse_quiz.png"))
            click_if_visible(page, '[data-ctx-hangup="1"]', 500) or click_if_visible(page, '[data-pip="hangup"]', 500)

            report["bicker_and_3_new_side_quests"] = {
                "bicker_ok": b_ok,
                "bicker_pills": bicker_pills,
                "gift_box_ok": g_ok,
                "choice_divine_ok": c_ok,
                "reverse_quiz_ok": r_ok,
                "errors": rec_1["errors"],
                "http_fail": rec_1["http_fail"],
                "api_chat": rec_1["api_chat"],
            }
            ctx.close()

            # 2. All 8 prereqs complete -> Act 8 unlock -> V4 Acts 1 -> 2
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
            page = ctx.new_page()
            rec_u = attach_monitors(page)
            page.goto(base + "/daxian-live-preview/", wait_until="networkidle")
            unlock_save = make_base_save(all_prereqs=True, v4_act="studio", journey_active=False)
            page.evaluate(f"(raw) => localStorage.setItem('{SAVE_KEY}', raw)", json.dumps(unlock_save))
            page.reload(wait_until="networkidle")
            page.wait_for_timeout(450)
            page.click("#resumeLiveBtn")
            page.wait_for_timeout(650)
            page.click("#queueBadgeBtn")
            page.wait_for_timeout(350)
            unlocked_btn = page.locator('[data-invite-id="tandaoyou"]').count()
            entered_v4 = False
            act1_to_act2 = False
            if unlocked_btn > 0:
                page.click('[data-invite-id="tandaoyou"]')
                page.wait_for_timeout(700)
                entered_v4 = page.locator("#act1ShakeCta, #act1ShakerBtn").count() > 0
                page.screenshot(path=str(OUT / "13_v4_act1_shaker.png"))
                click_if_visible(page, "#act1ShakeCta", 1200) or click_if_visible(page, "#act1ShakerBtn", 1200)
                page.wait_for_timeout(1400)
                click_if_visible(page, "#act1FlyBtn", 900)
                for _ in range(18):
                    if click_if_visible(page, "#v54CloseEyes", 900):
                        continue
                    if click_if_visible(page, "#v54BecomeGod", 1100):
                        continue
                    if page.locator("#act1CastWarpBtn").count() > 0:
                        break
                    page.wait_for_timeout(450)
                if page.locator("#act1CastWarpBtn").count() > 0:
                    page.screenshot(path=str(OUT / "14_v4_act1_warp_card.png"))
                    page.click("#act1CastWarpBtn")
                    page.wait_for_timeout(3600)
                    act1_to_act2 = page.locator("#act2StageHost, #v54FlightStage").count() > 0
                    page.screenshot(path=str(OUT / "15_v4_act2_la.png"))
            report["act8_and_v4_act1_act2"] = {
                "unlocked_btn": unlocked_btn,
                "entered_v4": entered_v4,
                "act1_to_act2": act1_to_act2,
                "errors": rec_u["errors"],
                "http_fail": rec_u["http_fail"],
                "api_chat": rec_u["api_chat"],
            }
            ctx.close()

            # 3. V4 Acts 3, 4, 5 (3D WebGL SwiftShader), 6 (Letter & Bloom), 7 (World + Sign-Off + Return to Studio)
            v4_report = {}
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
                act_save = make_base_save(all_prereqs=True, v4_act=act_id, journey_active=True)
                page.goto(base + "/daxian-live-preview/", wait_until="networkidle")
                page.evaluate(f"(raw) => localStorage.setItem('{SAVE_KEY}', raw)", json.dumps(act_save))
                page.reload(wait_until="networkidle")
                page.wait_for_timeout(450)
                page.click("#resumeLiveBtn")
                page.wait_for_timeout(1800)

                extra = {"overlay_mounted": page.locator(".v4-overlay").count() > 0}
                if act_id == "act5_particles":
                    page.wait_for_timeout(1200)
                    extra["canvas_count"] = page.locator("#act5CanvasHost canvas").count()
                    page.screenshot(path=str(OUT / shot_name))
                elif act_id == "act6_bloom":
                    page.wait_for_timeout(1200)
                    page.screenshot(path=str(OUT / shot_name))
                elif act_id == "act7_signoff":
                    page.screenshot(path=str(OUT / shot_name))
                    signed_off = click_if_visible(page, "#a7FormalSignOffBtn", 1200)
                    extra["signed_off_clicked"] = signed_off
                    page.wait_for_timeout(1200)
                    returned = click_if_visible(page, "#a7ReturnLiveBtn", 900)
                    extra["returned_to_studio"] = returned
                    if returned:
                        page.screenshot(path=str(OUT / "21_returned_studio_endless.png"))
                        page.click("#queueBadgeBtn")
                        page.wait_for_timeout(350)
                        extra["queue_count_after_return"] = page.locator("[data-accept-id]").count()
                        page.click("#closeDrawerBtn")
                else:
                    page.screenshot(path=str(OUT / shot_name))

                v4_report[act_id] = {
                    "extra": extra,
                    "errors": rec_a["errors"],
                    "http_fail": rec_a["http_fail"],
                    "api_chat": rec_a["api_chat"],
                }
                ctx.close()
                if gl_browser:
                    gl_browser.close()
            report["v4_acts_3_to_7"] = v4_report

            # 4. Asset failure graceful degradation (abort studio_tree_cutout.png) + real legacy save migration
            ctx_fb = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
            page_fb = ctx_fb.new_page()
            rec_fb = attach_monitors(page_fb)
            page_fb.route("**/studio_tree_cutout.png", lambda route: route.abort())
            legacy = make_base_save(all_prereqs=False)
            legacy["studioPaused"] = True
            page_fb.goto(base + "/daxian-live-preview/", wait_until="networkidle")
            page_fb.evaluate(f"(raw) => localStorage.setItem('{SAVE_KEY}', raw)", json.dumps(legacy))
            page_fb.reload(wait_until="networkidle")
            page_fb.wait_for_timeout(1200)
            fallback_visible = page_fb.locator(".asset-fallback-banner").count() > 0
            if fallback_visible:
                page_fb.screenshot(path=str(OUT / "22_asset_fallback_banner.png"))
            page_fb.click("#resumeLiveBtn")
            page_fb.wait_for_timeout(600)
            body_text = page_fb.inner_text("body")
            legacy_no_pause_ui = ("先玩会儿" not in body_text) and ("接着播" not in body_text)
            report["legacy_and_asset_fallback"] = {
                "fallback_banner_visible": fallback_visible,
                "legacy_no_pause_ui": legacy_no_pause_ui,
                "pageerrors": [e for e in rec_fb["errors"] if "pageerror" in e],
                "api_chat": rec_fb["api_chat"],
            }
            ctx_fb.close()
        finally:
            browser.close()
            server.shutdown()

    (OUT / "final_checks_report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
