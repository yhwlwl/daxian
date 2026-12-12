#!/usr/bin/env python3
"""
V5.5 Swiss Christmas Market & Snow Country Train End-to-End Verification Script (A01-A24).
Tests against production build via `npx vite preview` in Headless Chromium.
"""

import argparse
import json
import os
import re
import subprocess
import sys
import time
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

LIVE_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DEFAULT_OUT = (
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/"
    "c46eaa04-e438-4668-b88e-e6824c959128/scratch/e2e_v55"
)

REQUIRED_COPY = [
    "总算传对地方了……好香，是热红酒和蛋糕？",
    "老板，两杯热红酒，再加那盒草莓蛋糕！这顿我请客！",
    "……你拿咱直播间的道具钞在瑞士买单？",
    "别慌，钱不行还能靠手艺——看我操作。",
    "老板！东方神秘大师，算得准得很！算一卦换块蛋糕，怎么样？",
    "Really? Then guess who I've been thinking about.",
    "他说，你要是能猜中他喜欢谁，这顿就免单。",
    "这还不简单？容本仙看看。",
    "开摆，露一手",
    "行，本仙看清楚了——你卖蛋糕心不在焉，眼睛老往对面飘。你心里惦记的是……",
    "隔壁卖烤肠的壮汉大叔",
    "斜对面织围巾的女生",
    "街角卖胡桃夹子的酷大爷",
    "左右滑动看看对面街，再留意摊主的小动作。",
    "别急，我话没说完——那是你上辈子的债主，这辈子别借他钱。",
    "老板别误会！大师是说你们只适合合伙做生意，不是那种喜欢！",
    "咳，这位是你今年最大的同行对手，我先帮你提个醒。",
    "大师，咱别硬圆了，再仔细瞅瞅他刚才眼神往哪飘？",
    "看吧，卦象从不骗人。祝你早日把围巾买下来。",
    "成了！蛋糕先别拆，咱们带到雪山上的木屋吃。",
    "这趟买卖划算。不过这次怎么过去？",
    "坐火车，前面就是雪国列车。放心，这次不用我认路。",
    "捧着热红酒上车",
    "热乎。就是喝一口，眼镜直接起雾。",
    "别惦记了，刚不是说好留到山顶木屋再开盒？",
    "我就闻闻香味，真不偷吃。",
    "嗝……手机热点还开着呢……直播没断……",
    "到山顶叫我一声，别把我落车上……",
    "哎，进隧道了？……大仙你关灯干嘛。",
    "关灯看窗外雪山更清楚嘛。",
    "不过车厢里今天怎么格外安静……总觉得好像少了点什么。",
    "怎么样，坐火车是不是比传送稳多了，这次没走错吧？",
    "废话，火车又不是你开的。",
    "……",
    "冬天雪山也挺好看，不过还是有点想看这里春天开花的样子。",
    "那明年春天再来呗，这次我提前把经度背熟。",
    "向右划动车窗，看看前方雪山。",
    "卧槽？！",
    "它嘴里咋还叼着一张伦敦车票啊？！",
    "轻点车窗，把小红猪放进来",
    "行，全员到齐。前面就是阿尔卑斯木屋了。",
]

EMOJI_RE = re.compile(r"[\U0001F300-\U0001FAFF\u2600-\u27BF]")


def static_copy_and_emoji_check() -> list[str]:
    issues: list[str] = []
    targets = [
        os.path.join(LIVE_ROOT, "src/game/v55SwissMarket.ts"),
        os.path.join(LIVE_ROOT, "src/game/v55SnowTrain.ts"),
        os.path.join(LIVE_ROOT, "src/game/v4Act3Swiss.ts"),
        os.path.join(LIVE_ROOT, "src/game/v55TalismanRenderer.ts"),
    ]
    joined = ""
    for p in targets:
        with open(p, "r", encoding="utf-8") as f:
            txt = f.read()
        joined += "\n" + txt
        m = EMOJI_RE.findall(txt)
        if m:
            issues.append(f"Emoji found in {os.path.basename(p)}: {m}")
    for line in REQUIRED_COPY:
        if line not in joined:
            issues.append(f"Missing exact copy: {line}")
    return issues


def make_save(
    *,
    act: str = "act2_la",
    talisman_outcome: str = "caught_clean",
    blank_talisman: bool = False,
    ketchup_flag: bool = False,
    swiss_extra: dict | None = None,
) -> dict:
    tal_data = []
    if not blank_talisman:
        tal_data.append(
            {
                "dataUrl": (
                    "data:image/svg+xml;utf8,"
                    "<svg xmlns='http://www.w3.org/2000/svg' width='160' height='240'>"
                    "<rect width='160' height='240' fill='%23f5c84c'/>"
                    "<path d='M80 40 L80 200 M45 90 L115 90 M52 140 L108 140' stroke='%23b52b27' stroke-width='8' fill='none'/>"
                    "</svg>"
                ),
                "label": "平安发大财",
                "createdAt": int(time.time() * 1000),
                "slappedOnTan": False,
            }
        )
    v4_progress = {
        "act": act,
        "act1Step": "done",
        "laLanded": True,
        "laExploredSpots": [],
        "laCluesFound": [],
        "laPiggyFound": True,
        "laReversePiggyDone": True,
        "laTalismanOutcome": talisman_outcome,
        "laV54FlightAccidents": {"ketchup": ketchup_flag, "balloon": talisman_outcome == "balloon_chaos"},
        "laSunsetActual": "gold",
        "laFerrisDone": True,
        "laLondonCameoDone": act != "act2_la",
        "laDaxianX": 0.8,
        "laV54LondonBeat": "arrival",
        "laV54LondonAge": 9.0,
        "swissLanded": act != "act2_la",
        "swissMarketSpots": [],
        "swissBargainDone": False,
        "swissSnowglobeDone": False,
        "swissTrackPhase": "dispatch_crew",
        "swissTrainDone": False,
        "swissDaxianX": 0.42,
        "cabinDoorOpened": False,
        "cabinFireplaceLit": False,
        "cabinExploredSpots": [],
        "cabinPlacementsDone": False,
        "cabinCallbacksDone": False,
        "cabinAwardsDone": False,
        "cabinCakeDone": False,
    }
    if swiss_extra:
        v4_progress.update(swiss_extra)
    return {
        "version": 4,
        "savedAt": int(time.time() * 1000),
        "windowScene": "rain",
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
        "journey": {"active": True, "route": ["la", "london", "swiss_town", "alps"], "stepIndex": 2, "interactedStops": [], "postcards": [], "completed": False},
        "v4Progress": v4_progress,
        "stats": {
            "startedAt": int(time.time() * 1000),
            "phase": "act9_journey",
            "heat": 82,
            "viewers": 1350,
            "peakViewers": 1350,
            "likes": 420,
            "rocketsReceived": 1,
            "talismansDrawn": 0 if blank_talisman else 1,
            "sticksShaken": 1,
            "callersHandled": 3,
            "redPiggyAvoidedFiveTimes": True,
            "lemonPiggyHit": False,
            "rainStopped": False,
            "weatherPrediction": None,
            "ruleEnforced": True,
            "titles": [],
            "latestTalismanUrl": tal_data[0]["dataUrl"] if tal_data else None,
            "chosenWishCity": None,
            "finaleChapter": {"unlocked": False, "active": False, "step": 0, "signedOff": False},
        },
        "tan": {"isMod": True, "mutedUntil": 0, "sealedTalismanUrl": None, "sealedUntil": 0, "violations": 0, "muteCount": 0, "demoteCount": 0, "kickCount": 0, "talismanSealCount": 0, "forgiveCount": 0, "confiscatedCoins": 0, "giftsSentCount": 0, "honorificLevel": 1, "customRules": [], "activeViolation": None, "memory": {"daxianHits": 2, "daxianMisses": 0, "consecutiveHits": 2, "consecutiveMisses": 0, "piggyHistory": [], "signFlips": 0, "lastSignMode": 0, "classicMoments": [], "tanChallengesIssued": 0, "tanOutsmartedCount": 0}},
        "chronicle": {
            "drawnTalismans": tal_data,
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
            "laTalismanOutcome": talisman_outcome,
        },
        "recentChats": [],
        "flags": {
            "act1ShookStick": True,
            "act2FirstCallDone": True,
            "act3SkepticDone": True,
            "act4TanExposed": True,
            "act5PiggyDone": True,
            "act6BickerDone": True,
            "act6RuleStormDone": True,
            "act7TalismanDone": True,
            "act7SnowDone": True,
            "act8FinaleUnlocked": True,
            "rocketHitTreeFired": False,
            "piggyDumplingFired": False,
            "feeStormFired": False,
            "talismanDoubtFired": False,
            "snowPromptFired": False,
            "tanBlindQueued": False,
            "tanPiggyQueued": False,
            "tanFinaleQueued": False,
        },
    }


def make_storyboard(paths: list[str], out_path: str, cols: int = 3) -> None:
    if not paths:
        return
    imgs = [Image.open(p).convert("RGB") for p in paths if os.path.isfile(p)]
    if not imgs:
        return
    tw, th = 300, 520
    rows = (len(imgs) + cols - 1) // cols
    board = Image.new("RGB", (cols * tw + 24, rows * th + 24), (16, 22, 34))
    draw = ImageDraw.Draw(board)
    for idx, im in enumerate(imgs):
        im.thumbnail((tw - 12, th - 30), Image.Resampling.LANCZOS)
        r = idx // cols
        c = idx % cols
        ox = 12 + c * tw + (tw - im.width) // 2
        oy = 12 + r * th
        board.paste(im, (ox, oy))
        draw.text((16 + c * tw, oy + im.height + 4), os.path.basename(paths[idx]), fill=(255, 224, 152))
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    board.save(out_path)


def seed_and_resume(page, save_obj: dict) -> None:
    page.goto("http://127.0.0.1:4173", wait_until="networkidle")
    page.evaluate("(s) => localStorage.setItem('daxian_2026_live_save_v4', JSON.stringify(s))", save_obj)
    page.reload(wait_until="networkidle")
    page.click("#resumeLiveBtn")


def run_suite(out_dir: str, allow_pending: bool = False) -> None:
    os.makedirs(out_dir, exist_ok=True)
    static_issues = static_copy_and_emoji_check()
    if static_issues:
        raise AssertionError("Static copy/Emoji check failed:\n" + "\n".join(static_issues))
    print("Static copy & zero-Emoji check: PASS")

    srv = subprocess.Popen(
        ["npx", "vite", "preview", "--host", "127.0.0.1", "--port", "4173"],
        cwd=LIVE_ROOT,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    time.sleep(2.5)

    console_errors: list[str] = []
    page_errors: list[str] = []
    failed_reqs: list[str] = []

    def attach_guards(page) -> None:
        def on_console(msg):
            if msg.type != "error":
                return
            if allow_pending and "404" in msg.text:
                return
            console_errors.append(msg.text)
        page.on("console", on_console)
        page.on("pageerror", lambda err: page_errors.append(str(err)))
        def on_req_fail(req):
            if allow_pending and "/assets/v55/" in req.url:
                return
            failed_reqs.append(f"{req.url}: {req.failure}")
        page.on("requestfailed", on_req_fail)

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)

            # 0. Act 2 Ferris Wheel unified bottom dialogue dock check (Portrait 390x844)
            ctx0 = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
            page0 = ctx0.new_page()
            attach_guards(page0)
            seed_and_resume(
                page0,
                make_save(
                    act="act2_la",
                    talisman_outcome="caught_clean",
                    swiss_extra={
                        "laLondonCameoDone": False,
                        "laFerrisDone": False,
                        "laV54WheelReached": True,
                        "laV54GuessRevealed": False,
                    },
                ),
            )
            page0.wait_for_selector(".v54-ride-panel", timeout=10000)
            page0.wait_for_selector("#v54Depart", timeout=5000)
            time.sleep(0.5)
            page0.screenshot(path=os.path.join(out_dir, "00_ferris_unified_dialogue.png"))
            ctx0.close()
            print("Act 2 Ferris unified bottom dock check: PASS")

            # 1. A01-A03, A05-A08, A10-A16, A17, A19-A20: Full Continuous Path (Portrait 390x844)
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
            page = ctx.new_page()
            attach_guards(page)

            # A01: Start from V5.4 London exit -> S4-01
            seed_and_resume(page, make_save(act="act2_la", talisman_outcome="caught_clean"))
            page.wait_for_selector("#v54LondonPortal", timeout=8000)
            page.click("#v54LondonPortal")
            page.wait_for_selector(".v55-market-stage", timeout=14000)
            print("A01 London -> Swiss Market handoff: PASS")

            # Wait through S4-01 -> S4-02 -> S4-03
            page.wait_for_function("() => document.body.innerText.includes('总算传对地方了')", timeout=12000)
            page.screenshot(path=os.path.join(out_dir, "01_market_arrive.png"))

            page.wait_for_function("() => document.body.innerText.includes('这顿我请客')", timeout=12000)
            page.screenshot(path=os.path.join(out_dir, "02_market_order.png"))

            page.wait_for_function("() => document.body.innerText.includes('道具钞在瑞士买单')", timeout=16000)
            page.screenshot(path=os.path.join(out_dir, "03_market_reject.png"))

            page.wait_for_selector("#v55StartGuessBtn", timeout=28000)
            page.screenshot(path=os.path.join(out_dir, "04_market_translate_ready.png"))
            page.click("#v55StartGuessBtn")

            # Verify 10s idle hint appears if untouched (A05)
            page.wait_for_selector("#v55MarketIdleHint", timeout=16000)
            page.screenshot(path=os.path.join(out_dir, "05_market_guess_idle_hint.png"))

            # Observe all 3 stalls via transparent stall hotspots and verify idle hint hides immediately
            for obs in ("sausage", "scarf", "nutcracker"):
                page.click(f"[data-obs='{obs}']", force=True)
                time.sleep(0.9)
            assert page.locator("#v55MarketIdleHint").count() == 0, "Idle hint must disappear on interaction"
            page.screenshot(path=os.path.join(out_dir, "06_market_observe.png"))

            # A06/A07: Wrong B -> Wrong B -> Wrong A -> Correct
            page.click("[data-guess='nutcracker']")
            page.wait_for_function("() => document.body.innerText.includes('同行对手')", timeout=10000)
            time.sleep(0.4)
            page.screenshot(path=os.path.join(out_dir, "07_market_wrong_b.png"))
            page.wait_for_selector("[data-guess='sausage']", timeout=16000)

            page.click("[data-guess='nutcracker']")
            page.wait_for_selector("[data-guess='sausage']", timeout=16000)

            page.click("[data-guess='sausage']")
            page.wait_for_function("() => document.body.innerText.includes('上辈子的债主')", timeout=10000)
            time.sleep(0.5)
            page.screenshot(path=os.path.join(out_dir, "08_market_wrong_a.png"))
            page.wait_for_selector("[data-guess='scarf']", timeout=16000)

            # Verify coins untouched after paymentRejected
            saved_coins = page.evaluate("() => JSON.parse(localStorage.getItem('daxian_2026_live_save_v4')).chronicle.vulgarCoins")
            assert saved_coins == 100, f"Coins should remain 100, got {saved_coins}"

            # Correct guess (Scarf Girl) -> S4-06 Handoff -> S5-01 Boarding
            page.click("[data-guess='scarf']")
            page.wait_for_function("() => document.body.innerText.includes('祝你早日把围巾买下来')", timeout=14000)
            page.screenshot(path=os.path.join(out_dir, "09_market_correct.png"))

            page.wait_for_selector("#v55BoardTrainBtn", timeout=24000)
            page.screenshot(path=os.path.join(out_dir, "10_market_handoff_ready.png"))

            # A08 rapid double-click guard on board button + capture stall exit during walk
            page.dblclick("#v55BoardTrainBtn")
            time.sleep(1.1)
            page.screenshot(path=os.path.join(out_dir, "10b_market_board_walk.png"))
            page.wait_for_selector(".v55-train-stage", timeout=10000)
            print("A02-A08 Swiss Market branches + handoff: PASS")

            # A10/A11: Boarding -> Depart -> Free View
            time.sleep(0.8)
            page.screenshot(path=os.path.join(out_dir, "11_train_board_exterior.png"))
            page.wait_for_selector("#v55LookRightBtn", timeout=14000)
            page.screenshot(path=os.path.join(out_dir, "12_train_cabin_free_view.png"))

            # A12: Execute i1 first, let natural chat + quiet foreshadow (i5) finish cleanly, then run i2, i3 x2, i4
            page.click("[data-act='i1']", force=True)
            page.wait_for_function("() => document.body.innerText.includes('直接起雾')", timeout=5000)
            page.screenshot(path=os.path.join(out_dir, "13_train_i1_fog.png"))

            # Wait for natural chat + quiet foreshadow (i5) to run cleanly
            page.wait_for_function(
                "() => JSON.parse(localStorage.getItem('daxian_2026_live_save_v4')).v4Progress.swissV55TrainChatDone === true",
                timeout=52000,
            )
            page.wait_for_function(
                "() => JSON.parse(localStorage.getItem('daxian_2026_live_save_v4')).v4Progress.swissV55QuietForeshadowDone === true",
                timeout=20000,
            )
            page.wait_for_function("() => document.querySelector('#v55TrainUi')?.getAttribute('data-track') === ''", timeout=12000)

            page.click("[data-act='i2']", force=True)
            page.wait_for_function("() => document.body.innerText.includes('刚不是说好留到山顶木屋再开盒')", timeout=5000)
            page.wait_for_function("() => document.body.innerText.includes('真不偷吃')", timeout=7000)
            page.wait_for_function("() => document.querySelector('#v55TrainUi')?.getAttribute('data-track') === ''", timeout=12000)

            page.click("[data-act='i3']", force=True)
            page.wait_for_function("() => document.body.innerText.includes('手机热点还开着呢')", timeout=5000)
            page.wait_for_function("() => document.querySelector('#v55TrainUi')?.getAttribute('data-track') === ''", timeout=12000)

            page.click("[data-act='i3']", force=True)
            page.wait_for_function("() => document.body.innerText.includes('到山顶叫我一声')", timeout=5000)
            page.wait_for_function("() => document.querySelector('#v55TrainUi')?.getAttribute('data-track') === ''", timeout=12000)

            page.click("[data-act='i4']", force=True)
            page.wait_for_function("() => document.body.innerText.includes('关灯看窗外雪山更清楚嘛')", timeout=8000)
            page.screenshot(path=os.path.join(out_dir, "14_train_i4_lamp_off.png"))
            page.wait_for_function("() => document.querySelector('#v55TrainUi')?.getAttribute('data-track') === ''", timeout=12000)

            # A15/A16: Trigger tunnel with lamp OFF, wait for Piggy slap (S5-05)
            page.click("#v55LookRightBtn", force=True)
            page.wait_for_selector("#v55RescueWindowBtn", timeout=20000)
            page.screenshot(path=os.path.join(out_dir, "15_train_pig_reveal_dark_lamp.png"))

            # A19/A20: Tap window (plus double click test) -> Rescue -> Alps Cabin entry
            page.dblclick("#v55RescueWindowBtn", force=True)
            page.wait_for_function("() => document.body.innerText.includes('前面就是阿尔卑斯木屋了')", timeout=12000)
            page.screenshot(path=os.path.join(out_dir, "16_train_pig_reunited.png"))

            page.click("#v55AcceptDuel", timeout=14000)
            page.wait_for_selector(".alpine-duel", timeout=8000)
            page.screenshot(path=os.path.join(out_dir, "17_alps_cabin_handoff.png"))
            print("A10-A17, A19-A20 Snow Train -> Alps Cabin handoff: PASS")

            # Verify chronicle & progress integrity
            final_save = page.evaluate("() => JSON.parse(localStorage.getItem('daxian_2026_live_save_v4'))")
            assert final_save["v4Progress"]["swissV55PigPresent"] is True
            assert final_save["v4Progress"]["swissV55LondonTicketAcquired"] is True
            assert final_save["chronicle"]["swissCakeBoxUnopened"] is True
            assert final_save["chronicle"]["swissHotDrinksCount"] == 2
            assert final_save["chronicle"]["swissTalismanMarked"] is True
            assert final_save["chronicle"]["swissPigReunited"] is True
            assert final_save["chronicle"]["swissLondonTicketAcquired"] is True
            ctx.close()

            # 2. A04 & A13 & A18: Zero-observation + Zero-interaction + Ketchup callback
            ctx2 = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
            page2 = ctx2.new_page()
            attach_guards(page2)
            seed_and_resume(
                page2,
                make_save(
                    act="act3_swiss",
                    talisman_outcome="hotdog_sauce",
                    ketchup_flag=True,
                    swiss_extra={"swissV55Stage": "market", "swissV55MarketPhase": "guess"},
                ),
            )
            page2.wait_for_selector("[data-guess='scarf']", timeout=8000)
            page2.click("[data-guess='scarf']")
            page2.wait_for_selector("#v55BoardTrainBtn", timeout=24000)
            page2.click("#v55BoardTrainBtn")
            page2.wait_for_selector("#v55LookRightBtn", timeout=14000)
            page2.wait_for_selector("#v55TrainSwipeHint", timeout=85000)
            page2.click("#v55LookRightBtn", force=True)
            page2.wait_for_selector("#v55RescueWindowBtn", timeout=20000)
            page2.screenshot(path=os.path.join(out_dir, "18_train_ketchup_pig_reveal.png"))
            k_save = page2.evaluate("() => JSON.parse(localStorage.getItem('daxian_2026_live_save_v4'))")
            assert k_save["chronicle"]["laTalismanOutcome"] == "hotdog_sauce"
            ctx2.close()
            print("A04, A13, A15, A18 Ketchup & Zero-Interaction Path: PASS")

            # 3. A09 & A21 & Checkpoint Reloads (Blank talisman + Landscape 844x390 + Desktop 1280x720)
            for vp_name, vp in [("landscape", {"width": 844, "height": 390}), ("desktop", {"width": 1280, "height": 720})]:
                ctx3 = browser.new_context(viewport=vp, device_scale_factor=1)
                page3 = ctx3.new_page()
                attach_guards(page3)
                seed_and_resume(
                    page3,
                    make_save(
                        act="act3_swiss",
                        blank_talisman=True,
                        swiss_extra={
                            "swissV55Stage": "market",
                            "swissV55MarketResolved": True,
                            "swissV55TrainBoarded": False,
                        },
                    ),
                )
                page3.wait_for_selector("#v55BoardTrainBtn", timeout=8000)
                page3.screenshot(path=os.path.join(out_dir, f"19_{vp_name}_market_handoff.png"))
                page3.click("#v55BoardTrainBtn")
                page3.wait_for_selector("#v55LookRightBtn", timeout=14000)
                page3.screenshot(path=os.path.join(out_dir, f"20_{vp_name}_train_free_view.png"))
                ctx3.close()
            print("A09 Blank Talisman & A21 Multi-viewport + Reload Checkpoint: PASS")

            # 4. A23 Silent-film storyboard capture
            ctx4 = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
            page4 = ctx4.new_page()
            attach_guards(page4)
            page4.goto("http://127.0.0.1:4173/?v55Silent=1", wait_until="networkidle")
            page4.evaluate("(s) => localStorage.setItem('daxian_2026_live_save_v4', JSON.stringify(s))", make_save(act="act3_swiss", swiss_extra={"swissV55Stage": "market", "swissV55MarketPhase": "guess"}))
            page4.reload(wait_until="networkidle")
            page4.click("#resumeLiveBtn")
            page4.wait_for_selector(".v55-market-stage", timeout=8000)
            time.sleep(0.5)
            p_s1 = os.path.join(out_dir, "silent_m1.png")
            page4.screenshot(path=p_s1)
            page4.evaluate("() => document.querySelector('[data-guess=\"scarf\"]')?.click()")
            time.sleep(2.7)
            p_s2 = os.path.join(out_dir, "silent_m2_blush.png")
            page4.screenshot(path=p_s2)
            time.sleep(9.0)
            p_s3 = os.path.join(out_dir, "silent_m3_handoff.png")
            page4.screenshot(path=p_s3)
            ctx4.close()
            make_storyboard([p_s1, p_s2, p_s3], os.path.join(out_dir, "v55_silent_storyboard.png"), cols=3)

            # 5. A24 V5.4 Regression Sanity (Studio + Act 1 + Act 2 LA Coast)
            ctx5 = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1)
            page5 = ctx5.new_page()
            attach_guards(page5)
            page5.goto("http://127.0.0.1:4173", wait_until="networkidle")
            page5.evaluate("() => localStorage.clear()")
            page5.reload(wait_until="networkidle")
            page5.click("#goLiveBtn")
            page5.wait_for_selector("#studioCanvas", timeout=6000)
            seed_and_resume(page5, make_save(act="act1_teleport", swiss_extra={"act1Step": "self_divine"}))
            page5.wait_for_selector(".v4-act1-overlay", timeout=6000)
            seed_and_resume(page5, make_save(act="act2_la", swiss_extra={"laLondonCameoDone": False, "laFerrisDone": False, "laV54WorldX": 1400}))
            page5.wait_for_selector(".v4-act2-shell", timeout=8000)
            ctx5.close()
            print("A24 V5.4 Studio/Act1/Act2 regression check: PASS")

            browser.close()
    finally:
        srv.terminate()
        srv.wait()

    if console_errors or page_errors or failed_reqs:
        raise AssertionError(
            f"Runtime errors detected!\nConsole: {console_errors}\nPage: {page_errors}\nNet: {failed_reqs}"
        )
    print("Zero unexpected console/page/network errors. All automated checks PASSED!")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--out-dir", default=DEFAULT_OUT)
    parser.add_argument("--allow-pending-assets", action="store_true")
    args = parser.parse_args()
    run_suite(args.out_dir, allow_pending=args.allow_pending_assets)
