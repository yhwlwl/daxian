# V5.5 瑞士圣诞市集 × 雪国列车 · 美术资产与验收状态核查表（阶段报告）

> 分支：`feat/v5-5-swiss-train`（基于已验收 V5.4 基线 `0b75629` 拉取）  
> 生图模型状态：内置 `gemini-3.1-flash-image` 触发滚动配额冷却（`retry after 4h54m23s`，约 06:54 本地时间重置）。

---

## 1. 资产产出总览（31 项计划资产 + 1 项程序纹理）

| 分类 | 状态 | 数量 | 明细 |
| --- | --- | --- | --- |
| 已调用生图模型生成并切帧/抠像 | 已完成 | **2 / 31**（8 帧 RGBA WebP） | `v55_npc_sausage`（M04 烤肠大叔 `public/assets/v55/npc_sausage/01-04.webp`）、`v55_npc_nutcracker`（M06 胡桃夹子酷大爷 `public/assets/v55/npc_nutcracker/01-04.webp`） |
| 确定性透明叠层 | 已完成 | **1 / 1**（1 帧 RGBA WebP） | `M08 prop_talisman_swiss_overlay.webp`（肉桂热红酒水晕 + 边缘细雪结霜叠加层） |
| 标准三视图参考合成 | 已完成 | **3 张 PNG** | `docs/v55_refs/ref_daxian.png`、`ref_penguin.png`、`ref_piggy.png` |
| 其余 3D 卡通资产 | **待生图（PENDING）** | **29 / 31** | 见 `docs/V55_IMAGE_PROMPTS.md` 中序号 `1–5、7、9–31`；已提供完整可复制提示词、参考图映射与切帧目录规格 |

- Pillow 校验：`public/assets/v55/**/*.webp` 当前共 **9** 份文件，`verify()` 全部通过（0 损坏）。
- 切帧与自动化管道：`daxian-live/tools/process_v55_assets.py` 已就绪；一旦剩余 29 项原图生成（由内置配额重置后补齐或用户协助生成放入目录），执行 `python3 tools/process_v55_assets.py --raw-dir <dir>` 即可一键完成 `#00FF00` 抠像、溢色清除、4×2/2×2 脚底对齐切帧、列车窗洞透明抠空与 `v55WindowRect.json` 坐标回写。

---

## 2. 验收状态声明（严格遵循实事求是原则）

- **代码逻辑、逐字文案、零 Emoji、状态机、多视口交互与跨幕衔接**：已在 Headless Chromium（`390×844`、`844×390`、`1280×720`）通过 `tools/verify_v55_swiss_train.py --allow-pending-assets` 逻辑链路实测（期间暂借 V5.4 已验收同角色资源作为降级显示）。
- **最终视觉分镜验收（A01–A24 正式过审）**：**PENDING ASSETS（未最终验收）**。因 29 项专属 3D 卡通资产尚待生图补齐，不得在缺失资产状态下宣称最终视觉分镜通过。
