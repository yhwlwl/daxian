"""Run against npm run preview (port 4173). Uses isolated non-debug saves."""
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

from verify_v55_swiss_train import make_save, seed_and_resume

OUT = Path(os.environ.get("DAXIAN_QA_OUT", "/tmp/daxian-arrival-qa"))
OUT.mkdir(parents=True, exist_ok=True)
SAVE = "() => JSON.parse(localStorage.getItem('daxian_2026_live_save_v4')).v4Progress"
TRAIN = {"swissV55Stage": "train", "swissV55TrainBoarded": True}


def run():
    with sync_playwright() as p:
        args = dict(executable_path=os.environ.get("CHROMIUM", "/usr/bin/chromium"), headless=True,
                    args=["--no-sandbox", "--disable-dev-shm-usage"])
        browser = p.chromium.launch(**args)
        problems = []
        for label, w, h, mode in [("phone", 390, 844, "no-preference"),
                                     ("landscape-reduced", 844, 390, "reduce")]:
            context = browser.new_context(viewport={"width": w, "height": h}, has_touch=True,
                                          is_mobile=True, reduced_motion=mode)
            page = context.new_page()
            page.on("pageerror", lambda err: problems.append(str(err)))
            resume_state = {**TRAIN, "swissV55TrainPhase": "pig_rescue"}
            if mode == "reduce":
                resume_state.update(swissV55PigPresent=True, swissV55LondonTicketAcquired=True)
            seed_and_resume(page, make_save(act="act3_swiss", swiss_extra=resume_state))
            if mode != "reduce":
                page.locator("#v55RescueWindowBtn").tap()
            page.get_by_text("到终点啦！", exact=False).wait_for(timeout=15000)
            page.get_by_text("阿尔卑斯 · 终点站", exact=False).wait_for(timeout=8000)
            page.wait_for_timeout(1900)
            page.screenshot(path=str(OUT / f"{label}-platform.png"))
            challenge = page.get_by_role("button", name="接下雪仗挑战")
            challenge.wait_for(timeout=8000)
            page.screenshot(path=str(OUT / f"{label}-yard.png"))
            assert page.locator(".alpine-duel").count() == 0
            assert page.evaluate(SAVE)["act"] == "act3_swiss"
            if mode == "reduce":
                page.reload()
                page.locator("#resumeLiveBtn").tap()
                challenge.wait_for(timeout=15000)
                assert page.locator(".alpine-duel").count() == 0
            page.wait_for_timeout(1500)
            assert challenge.is_visible()
            challenge.tap()
            start = page.get_by_role("button", name="开始打雪仗")
            start.wait_for(timeout=8000)
            save = page.evaluate(SAVE)
            assert save["swissTrainDone"] and save["swissV55LondonTicketAcquired"]
            assert save["act"] == "act4_alps_cabin" and save["snowDuel"] == "pending"
            start.tap()
            assert not start.is_visible()
            context.close()
            print(f"{label}: PASS", flush=True)
        for state in ("pending", "finished"):
            page = browser.new_page(viewport={"width": 390, "height": 844})
            seed_and_resume(page, make_save(act="act4_alps_cabin",
                                           swiss_extra={"swissTrainDone": True, "snowDuel": state}))
            page.locator(".alpine-duel" if state == "pending" else ".v56a-canvas").wait_for(timeout=12000)
            assert page.locator("#v55AcceptDuel").count() == 0
            page.close()
        debug = browser.new_page(viewport={"width": 390, "height": 844}, has_touch=True)
        debug.goto("http://127.0.0.1:4173/?debug=1")
        debug.evaluate("localStorage.setItem('daxian_2026_live_save_v4', 'test-mainline-sentinel')")
        debug.locator(".debug-chapter-toggle").tap()
        debug.locator("[data-debug-chapter='act3_train_arrival']").tap()
        debug.get_by_role("button", name="接下雪仗挑战").wait_for(timeout=16000)
        assert debug.evaluate("localStorage.getItem('daxian_2026_live_save_v4')") == "test-mainline-sentinel"
        print("Debug entry and isolated save: PASS", flush=True)
        assert not problems, problems
        print("Old duel and cabin saves: PASS", flush=True)


if __name__ == "__main__":
    run()
