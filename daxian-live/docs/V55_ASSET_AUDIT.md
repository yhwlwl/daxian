# V5.5 瑞士圣诞市集 × 雪国列车 · 美术资产与验收核查表（最终验收版）

> 分支：`feat/v5-5-swiss-train`（基于已验收 V5.4 基线 `0b75629` 拉取）  
> 验收模式：**Strict Mode（严格模式，未启用 `--allow-pending-assets`）—— 全部 31 项专属 3D 美术资产已完整接入并正式过审。**

---

## 1. 资产产出与本地清洗总览（31 / 31 原图集 + 1 项确定性纹理）

| 分类 | 状态 | 数量 | 明细 |
| --- | --- | --- | --- |
| 外部生图包原图（`sheets/`） | 已完整接收 | **31 / 31** | 来自 Google Drive `daxian_v55_swiss_train_assets.zip` 原始高清生成图（跳过包内存在缺陷的 `ready/` 与 `supplemental/`） |
| 本地管线处理产出（`public/assets/v55/`） | 已全部落盘并校验 | **131 份 RGBA WebP** | 覆盖市集背景/前景/摊主（`vendor_a` / `vendor_b`）、对街 NPC（`npc_sausage` / `npc_scarf` / `npc_nutcracker`）、市集/列车角色序列帧（`rabbit_*` / `penguin_*` / `pig_return_*`）、7 项道具（`props/`）及 12 张雪国列车分层场景/窗框背景（`train/`）；Pillow `verify()` **131/131 通过（0 损坏、0 缺失）** |
| 确定性透明叠层 | 已完成 | **1 / 1** | `M08 prop_talisman_swiss_overlay.webp`（肉桂热红酒水晕 + 边缘细雪结霜叠加层） |
| 列车窗洞透明几何坐标 | 已自动测量回写 | **1 份 JSON** | `src/game/v55WindowRect.json`：`{"x": 0.2119, "y": 0.0856, "w": 0.5663, "h": 0.4211}` |
| 标准三视图参考合成 | 已保留归档 | **3 张 PNG** | `docs/v55_refs/ref_daxian.png`、`ref_penguin.png`、`ref_piggy.png` |

---

## 2. 本轮本地修复与画面校准清单

1. **`tools/process_v55_assets.py` 无损抠像与切帧升级**：
   - 新增 `keep_largest_component`、`despill_yellow_green_trails` 与 `clean_frames` 清理标记（覆盖 `v55_rabbit_market_a`、`v55_rabbit_market_b`、`v55_penguin_market_a`、`v55_penguin_market_b`、`v55_rabbit_train_a`、`v55_pig_return_a`），彻底清除残余串帧红酒杯、星光粒子与误入角色元素。
   - 新增 `neutralize_counter_glass_green`：还原 `market_counter_fg.webp` 甜品玻璃展示柜通透质感（消除原 Drive 成图中残留的 4 万余个荧光绿像素）。
   - 为 `v55_market_props` 引入按列纯绿谷底分割逻辑，完整保留 `prop_cake_box.webp` 顶部红丝带蝴蝶结与干净正反面奇葩钞票。
2. **瑞士圣诞市集舞台校准（`v55AssetManifest.ts` & `v55SwissMarket.ts`）**：
   - 将 `MARKET_LAYOUT.stalls.*.yNorm` 抬升至 `0.495`，使对街烤肠大叔、织围巾女生与胡桃夹子酷大爷站位自然且完全避开前景摊主毛线帽遮挡。
   - 精准对齐木质甜品柜台（`counterTop`）、铜锅热红酒蒸汽、透明玻璃展示柜内草莓蛋糕盒及摊主微笑脸红/比嘘/递餐动作帧，替换/规避重复道具帧，并清空残留椭圆路人占位（`this.passers = []`）。
3. **雪国列车分层视差与多端构图校准（`v55SnowTrain.ts`）**：
   - 基于 `computeCabinGeometry`、`cabToScreen` 与 `drawCabinLayer` 实现竖屏 3 段式无畸变延展与横屏/桌面 Cover 构图，延长竖屏 `bottomY` 并用垂直镜像木地板 + 暗部渐变消除底边拉伸接缝。
   - 为 `drawTilingLayer` 接入 `getSeamlessTile`（72px 首尾羽化拼接缓存），解决阿尔卑斯夜景远景接缝及双月亮镜像问题，同时保留透明前景松林往返镜像无缝滚动。
   - 同步 `data-track` / `data-phase` 至 `#v55TrainUi` 属性，修复闲聊静默拍（`chatStep === 3`）期间自动化脚本触发交互的竞态。

---

## 3. 严格模式最终验收结果（`task-659`）

执行命令：`npx tsc --noEmit && npm run build && python3 -u tools/verify_v55_swiss_train.py`（未传 `--allow-pending-assets`）

- `npx tsc --noEmit`：0 错误通过。
- `npm run build`：Vite 生产构建 51 modules 通过（0 错误）。
- `Static copy & zero-Emoji check: PASS`（V5.5 文本零 Emoji、逐字文案一致）。
- `A01 London -> Swiss Market handoff: PASS`
- `A02-A08 Swiss Market branches + handoff: PASS`（拒收钞票静默拍、翻译变魔术、3 摊位观测、双错选与织围巾正确线、无观察直觉线全通）。
- `A10-A17, A19-A20 Snow Train -> Alps Cabin handoff: PASS`（站台上车、起雾茶杯/未开封蛋糕/热点蹭网/关灯看雪山/安静伏笔、自然闲聊与 2s 静默拍、隧道小红猪携伦敦车票拍窗、点击放行、全员到齐衔接第四幕阿尔卑斯木屋）。
- `A04, A13, A15, A18 Ketchup & Zero-Interaction Path: PASS`（零交互保护与番茄酱符箓彩蛋回调正常）。
- `A09 Blank Talisman & A21 Multi-viewport + Reload Checkpoint: PASS`（覆盖 `390×844` 竖屏、`844×390` 横屏、`1280×720` 桌面及存档读档恢复）。
- `A24 V5.4 Studio/Act1/Act2 regression check: PASS`（已验收 V5.4 及第四至七幕零回归）。
- 浏览器控制台 / 页面异常 / 网络请求：0 意外报错、0 资产 404。
- 实机截图全量人工复核：`01–20` 及 `v55_silent_storyboard.png` 均已逐张审看通过。
