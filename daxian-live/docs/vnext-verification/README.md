# VNext 验证记录

- `SPEC_VNext_Phase1-4.md`：原始开发任务书
- `verify_vnext_e2e.py` / `verify_vnext_final_checks.py` / `verify_vnext_targeted.py`：真实 Chromium(Playwright) E2E 脚本（子路径 `/daxian-live-preview/` 部署、手机/桌面视口）
- `*_report.json`：各轮运行结果（`final_checks_report.json` 为修复前的发现：v56b 404、兜底横幅覆盖；`targeted_report.json` 为修复后结果，均 0 errors / 0 404 / 0 `/api/chat`）
- `shots/`：压缩后的验证截图
- 自动化回归：`cd daxian-live && npx tsc --noEmit && npm run build && node tools/verify-freeplay-ai.mjs`

## 已知局限（如实说明）
- 浏览器为 Linux Chromium 模拟，非真机 iOS Safari。
- V4 第 3–7 幕通过存档检查点进入，未逐幕完整手玩；targeted 脚本中 `act1_to_act2` 因软件渲染下传送动画约 11s 超出脚本等待、`act7 returned_to_studio` 因脚本入口未经「回到圣诞夜」按钮而为 false，属脚本断言问题，截图显示传送漩涡正常播放。
- 生图额度用尽：仅生成 3 张谭道友揭晓图，其余提示词见 `../VNEXT_IMAGE_PROMPTS.md`。
