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
ARCHIVE_KEY = "daxian_v4_world_archive_v1"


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


def make_save(v4_act="studio", journey_active=False, signed_off=False):
    return {
        "version": 4,
        "savedAt": 1797660000000,
        "windowScene": "snow",
        "signMode": 1,
        "finaleCakeActive": False,
        "cakeCut": False,
        "treeTilted": False,
        "completedCallers": ["fish", "skeptic", "tan_blind_test", "bicker"],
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
            "callersHandled": 8,
            "talismansDrawn": 1,
            "sticksShaken": 2,
            "rocketsReceived": 1,
            "signFlips": 1,
            "titles": ["真算准了", "唤雪宗师"],
            "rainStopped": True,
            "weatherPrediction": "stop_to_snow",
            "redPiggyAvoidedFiveTimes": False,
            "lemonPiggyHit": True,
            "latestTalismanUrl": None,
            "phase": "act8_self_divine",
            "finaleChapter": {
                "unlocked": True,
                "journeyCompleted": signed_off,
                "signedOff": signed_off,
                "permanentWorldUnlocked": signed_off,
            },
        },
        "flags": {
            "act1ShookStick": True,
            "act2FirstCallDone": True,
            "act3SkepticDone": True,
            "act4TanExposed": True,
            "act5RedPiggyDone": True,
            "act5LemonPiggyDone": True,
            "act5PiggyDone": True,
            "reversePiggyDone": True,
            "act6BickerDone": True,
            "act6RuleStormDone": True,
            "act7TalismanDone": True,
            "act7SnowDone": True,
            "rocketHitTreeFired": False,
            "piggyDumplingFired": False,
            "feeStormFired": False,
            "talismanDoubtFired": True,
            "snowPromptFired": True,
            "tanBlindQueued": True,
            "tanPiggyQueued": True,
            "tanFinaleQueued": True,
        },
        "tan": {
            "isMod": True,
            "mutedUntil": 0,
            "sealedTalismanUrl": None,
            "sealedUntil": 0,
            "violations": 2,
            "muteCount": 1,
            "demoteCount": 0,
            "kickCount": 0,
            "talismanSealCount": 1,
            "forgiveCount": 1,
            "confiscatedCoins": 888,
            "giftsSentCount": 3,
            "honorificLevel": 1,
            "customRules": ["不许再提小红猪黑历史"],
            "activeViolation": None,
            "memory": {
                "daxianHits": 3,
                "daxianMisses": 1,
                "consecutiveHits": 1,
                "consecutiveMisses": 0,
                "piggyHistory": [{"target": "小红猪", "misses": 1, "avoidedFive": False}],
                "signFlips": 1,
                "lastSignMode": 1,
                "classicMoments": ["把窗外圣诞夜的雨喊停转雪"],
                "tanChallengesIssued": 1,
                "tanOutsmartedCount": 1,
            },
        },
        "chronicle": {
            "callerRecords": [
                {"callerId": "fish", "name": "小鱼干不加辣", "outcome": "hit", "summary": "隔屏盲猜小鱼干命中", "timestamp": 1797650000000},
                {"callerId": "skeptic", "name": "物理系阿哲", "outcome": "miss", "summary": "保温杯猜「热红酒」，开盖是「冰美式」", "timestamp": 1797650100000},
                {"callerId": "tan_blind_test", "name": "谭道友", "outcome": "hit", "summary": "盲猜谭道友命中 2/3 项", "timestamp": 1797650200000},
                {"callerId": "bicker", "name": "熬夜冠军小王", "outcome": "hit", "summary": "橘子失踪案断出真凶", "timestamp": 1797650300000},
            ],
            "piggyRecords": [{"target": "小红猪", "misses": 1, "avoidedFive": False, "timestamp": 1797650250000}],
            "reversePiggyRecords": [{"target": "小红猪", "hiddenIndex": 2, "tanTries": 3, "tanWon": False, "timestamp": 1797650280000}],
            "tanActions": [],
            "rulesCreated": ["不许再提小红猪黑历史"],
            "talismans": [],
            "souvenirs": [],
            "classicMoments": ["把窗外圣诞夜的雨喊停转雪"],
            "propChainEvents": ["rain_stopped", "piggy_sealed"],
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
            "completed": signed_off,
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
            # 1. Act 1 -> Act 2 full flow
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
            page = ctx.new_page()
            rec = attach_monitors(page)
            page.goto(base + "/daxian-live-preview/", wait_until="networkidle")
            page.evaluate(f"(raw) => localStorage.setItem('{SAVE_KEY}', raw)", json.dumps(make_save("studio", False)))
            page.reload(wait_until="networkidle")
            page.wait_for_timeout(400)
            page.click("#resumeLiveBtn")
            page.wait_for_timeout(600)
            page.click("#queueBadgeBtn")
            page.wait_for_timeout(300)
            page.click('[data-invite-id="tandaoyou"]')
            page.wait_for_timeout(700)
            click_if_visible(page, "#act1ShakeCta", 1300)
            click_if_visible(page, "#act1ToTanBtn", 800)
            click_if_visible(page, "#act1FlyBtn", 900)
            for _ in range(25):
                if click_if_visible(page, "#v54CloseEyes", 900):
                    continue
                if click_if_visible(page, "#v54BecomeGod", 1100):
                    continue
                if page.locator("#act1CastWarpBtn").count() > 0:
                    break
                page.wait_for_timeout(450)
            has_warp = page.locator("#act1CastWarpBtn").count() > 0
            act1_to_act2 = False
            if has_warp:
                page.screenshot(path=str(OUT / "14_v4_act1_warp_card.png"))
                page.click("#act1CastWarpBtn")
                for _ in range(16):
                    page.wait_for_timeout(600)
                    if page.locator("#act2StageHost, #v54FlightStage, .v4-act2-overlay").count() > 0:
                        act1_to_act2 = True
                        break
                page.screenshot(path=str(OUT / "15_v4_act2_la.png"))
            report["act1_to_act2"] = {
                "has_warp": has_warp,
                "act1_to_act2": act1_to_act2,
                "errors": rec["errors"],
                "http_fail": rec["http_fail"],
                "api_chat": rec["api_chat"],
            }
            ctx.close()

            # 2. Act 6 & Act 7 mobile + desktop wide (verify 0 v56b 404s!) + Return to Studio
            for label, vp in [("mobile", {"width": 390, "height": 844}), ("desktop", {"width": 1280, "height": 900})]:
                ctx = browser.new_context(viewport=vp, device_scale_factor=2 if label == "mobile" else 1)
                page = ctx.new_page()
                rec = attach_monitors(page)
                save = make_save("act6_bloom", True, False)
                page.goto(base + "/daxian-live-preview/", wait_until="networkidle")
                page.evaluate(f"(raw) => localStorage.setItem('{SAVE_KEY}', raw)", json.dumps(save))
                page.reload(wait_until="networkidle")
                page.wait_for_timeout(400)
                page.click("#resumeLiveBtn")
                page.wait_for_timeout(1500)
                report[f"act6_{label}"] = {
                    "overlay_mounted": page.locator(".v4-overlay").count() > 0,
                    "errors": rec["errors"],
                    "http_fail": rec["http_fail"],
                    "api_chat": rec["api_chat"],
                }
                ctx.close()

            # Act 7 with signedOffOnce archive -> verify Return to Studio + Queue drawer "回到圣诞夜"
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
            page = ctx.new_page()
            rec = attach_monitors(page)
            save = make_save("act7_signoff", True, True)
            archive = {
                "version": 1,
                "signedOffOnce": True,
                "completedAt": "2026-12-19T08:00:00.000Z",
                "stats": save["stats"],
                "tan": save["tan"],
                "chronicle": save["chronicle"],
            }
            page.goto(base + "/daxian-live-preview/", wait_until="networkidle")
            page.evaluate(
                f"([s, a]) => {{ localStorage.setItem('{SAVE_KEY}', s); localStorage.setItem('{ARCHIVE_KEY}', a); }}",
                [json.dumps(save), json.dumps(archive)],
            )
            page.reload(wait_until="networkidle")
            page.wait_for_timeout(400)
            page.click("#resumeLiveBtn")
            page.wait_for_timeout(1500)
            returned = click_if_visible(page, "#a7ReturnLiveBtn", 900)
            queue_world_btn = 0
            if returned:
                page.screenshot(path=str(OUT / "21_returned_studio_endless.png"))
                page.click("#queueBadgeBtn")
                page.wait_for_timeout(350)
                queue_world_btn = page.locator("button:has-text('回到圣诞夜')").count()
                page.click("#closeDrawerBtn")
            report["act7_signed_off_return"] = {
                "returned_to_studio": returned,
                "queue_world_btn": queue_world_btn,
                "errors": rec["errors"],
                "http_fail": rec["http_fail"],
                "api_chat": rec["api_chat"],
            }
            ctx.close()

            # 3. Act 7 desktop wide 404 check
            ctx = browser.new_context(viewport={"width": 1280, "height": 900}, device_scale_factor=1)
            page = ctx.new_page()
            rec = attach_monitors(page)
            save = make_save("act7_signoff", True, False)
            page.goto(base + "/daxian-live-preview/", wait_until="networkidle")
            page.evaluate(f"(raw) => localStorage.setItem('{SAVE_KEY}', raw)", json.dumps(save))
            page.reload(wait_until="networkidle")
            page.wait_for_timeout(400)
            page.click("#resumeLiveBtn")
            page.wait_for_timeout(1500)
            report["act7_desktop"] = {
                "overlay_mounted": page.locator(".v4-overlay").count() > 0,
                "errors": rec["errors"],
                "http_fail": rec["http_fail"],
                "api_chat": rec["api_chat"],
            }
            ctx.close()

            # 4. Fixed fallback banner z-index + zero mode-toggle buttons
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
            page = ctx.new_page()
            rec = attach_monitors(page)
            page.route("**/studio_tree_cutout.png", lambda route: route.abort())
            legacy = make_save("studio", False)
            legacy["studioPaused"] = True
            page.goto(base + "/daxian-live-preview/", wait_until="networkidle")
            page.evaluate(f"(raw) => localStorage.setItem('{SAVE_KEY}', raw)", json.dumps(legacy))
            page.reload(wait_until="networkidle")
            page.wait_for_timeout(1100)
            banner_vis = page.locator(".asset-fallback-banner").count() > 0
            page.screenshot(path=str(OUT / "22b_asset_fallback_banner_fixed.png"))
            page.click("#resumeLiveBtn")
            page.wait_for_timeout(500)
            pause_btns = page.locator('button:has-text("先玩会儿"), button:has-text("接着播")').count()
            report["fallback_and_buttons"] = {
                "banner_visible": banner_vis,
                "pause_toggle_buttons": pause_btns,
                "pageerrors": [e for e in rec["errors"] if "pageerror" in e],
                "api_chat": rec["api_chat"],
            }
            ctx.close()
        finally:
            browser.close()
            server.shutdown()

    (OUT / "targeted_report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
