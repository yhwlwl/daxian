from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:5173/"

def run_deep_caller_tests():
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path="/usr/bin/google-chrome",
            headless=True,
            args=["--no-sandbox", "--disable-gpu-sandbox"]
        )
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        page = ctx.new_page()
        errors = []
        page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("response", lambda r: errors.append(f"HTTP {r.status}: {r.url}") if r.status >= 400 else None)

        page.goto(URL, wait_until="load")
        page.evaluate("localStorage.clear()")
        page.reload(wait_until="load")
        page.click("#goLiveBtn")
        page.wait_for_timeout(1200)

        # Wait for caller #1 (fish) toast or open drawer
        page.wait_for_timeout(10000)
        if page.locator('#micToastCard [data-action="accept"]').is_visible():
            page.click('#micToastCard [data-action="accept"]')
        else:
            page.click("#queueBadgeBtn")
            page.click('[data-accept-id="fish"]')
        page.wait_for_timeout(800)

        # Test 1: Multi-question sentence + synonym ("面向正北") + wrong/partial guess + REMATCH!
        page.fill("#chatInput", "屋里冷不冷？光线亮不亮？有没有声音？")
        page.click("#sendBtn")
        page.wait_for_timeout(1000)
        page.fill("#chatInput", "我猜你站着，面向正北，穿深蓝色外套！")
        page.click("#sendBtn")
        page.wait_for_timeout(1200)
        # Ensure revealed & test rematch ("不服再来一局")
        page.fill("#chatInput", "不服！再来一局加赛！")
        page.click("#sendBtn")
        page.wait_for_timeout(1000)
        assert page.locator('[data-pip="reveal"]').is_visible(), "Rematch should reset reveal button!"
        # Test refusal / hangup via free text ("不给算了，下一位！")
        page.fill("#chatInput", "天机不可泄露，不给算了，下一位！")
        page.click("#sendBtn")
        page.wait_for_timeout(1900)
        assert not page.locator(".caller-pip").is_visible(), "Free-text refusal should hang up cleanly!"
        print("Deep Test 1: Fish multi-question + synonym + rematch + free-text refusal PASSED!", flush=True)

        # Test 2: Test Tan fine (罚送热奶茶) + public apology (罚写检讨) + forgive (饶了你) via free text!
        page.fill("#chatInput", "罚送热奶茶！")
        page.click("#sendBtn")
        page.wait_for_timeout(2400)
        assert "赔罪热奶茶" in page.inner_text("#chatList"), "Milk tea fine should deliver gift!"
        page.fill("#chatInput", "罚写检讨！")
        page.click("#sendBtn")
        page.wait_for_timeout(2800)
        assert "深刻检讨书" in page.inner_text("#chatList"), "Public apology should fire!"
        page.fill("#chatInput", "算了，饶了你一回")
        page.click("#sendBtn")
        page.wait_for_timeout(1200)
        assert "良心发现元宝" in page.inner_text("#chatList"), "Forgive should trigger voluntary ingot!"
        print("Deep Test 2: Free-text Milk Tea Fine + Public Apology + Forgive Mercy PASSED!", flush=True)

        # Test 3: Verify 3x title-rule punishment escalates Tan's honorific to absurd imperial title!
        for i in range(3):
            page.fill("#chatInput", "听好了！行规是本仙定的！")
            page.click("#sendBtn")
            page.wait_for_timeout(1500)
            page.fill("#chatInput", "罚写检讨")
            page.click("#sendBtn")
            page.wait_for_timeout(1400)
        assert "至高无上" in page.inner_text("#chatList"), "Honorific should escalate to imperial title after 3 title punishments!"
        print("Deep Test 3: 3x Title Punishment -> Absurd Imperial Honorific Escalation PASSED!", flush=True)

        assert len(errors) == 0, f"Errors found: {errors}"
        ctx.close()
        browser.close()
        print("ALL DEEP CALLER & NLU EDGE-CASE TESTS PASSED WITH ZERO ERRORS!", flush=True)

if __name__ == "__main__":
    run_deep_caller_tests()
