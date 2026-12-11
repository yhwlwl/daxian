# V5.6A 雪夜木屋与失控施法 · 交付与验收审计报告

- **执行依据**：`Daxian_V5_6A_Cabin_Production_Plan_FINAL.md`
- **基线提交**：`ba270d3`（分支 `feat/v5-5-swiss-train`）
- **核心范围**：第四幕（阿尔卑斯雪夜木屋入屋 -> 冷暖生火 -> 自由探索 -> 亲笔符异动 -> D1–D4 失控施法四段差异化操作 -> 阳台推门 -> 阳台上轻触带旅途痕迹的亲笔符 -> 边缘先化为星尘解体 -> 无缝接入第五幕原粒子银河，取消原草莓蛋糕小游戏）。
- **冻结保护核验**：
  - `src/engine/miracleParticles3D.ts`：**0 行改动**（`git diff` 为空）。
  - `src/game/v4Act6Bloom.ts`（第六幕山谷花开与圣诞来信文案）：**0 行改动**。
  - 第一至三幕（直播间、LA、瑞士集市与观光列车）核心玩法：**0 行改动**。

---

## 1. 改动范围与核心架构

| 文件 | 变更说明 |
|---|---|
| `src/game/v56aCabinAssetManifest.ts` | 新增 V5.6A 资产注册表、1440×810 像素锁定木屋空间坐标 `CABIN_LAYOUT` 及安全回退加载器 |
| `src/game/v56aCabinWorld.ts` | 新增 11 阶段雪夜木屋交互演出引擎（`cabin_arrival` -> `cabin_fire` -> `cabin_explore` -> `talisman_anomaly` -> `draw_spell` -> `stabilize_talisman` -> `rescue_penguin` -> `guide_starlight` -> `balcony_door` -> `balcony_talisman` -> `talisman_dissolve`），含统一金光能量转移流、离屏起雾擦窗蒙版、L0–L3 四级防迷茫与等价输入、操作期镜头锁定、旧蛋糕存档安全迁移 `resolveInitialCabinStage` 与合批星尘渲染 |
| `src/game/v4Act4Cabin.ts` | 替换原草莓蛋糕第四幕协调器为 V5.6A 木屋协调器，支持静音开关、`?v56aSilent=1` 默片 QA 模式、预加载及 `entrySource?: 'train' \| 'snowball'` 未来入口钩子 |
| `src/game/v4Act5Particles.ts` | 仅增加非侵入式可选参数 `fromBalconyStardust?: boolean`：当由阳台星尘无缝承接时直接进入原银河 `initialStage: 'galaxy'` 并触发星流扩散，避免再次长按符纸，且不改动任何粒子渲染器逻辑 |
| `src/game/v4Director.ts` | 接通第四幕冷暖环境音与静音回调，衔接 `act5FromBalcony` 无缝进银河标记 |
| `src/engine/audio.ts` / `src/game/simulation.ts` / `src/main.ts` | 新增木屋程序化拟音（`door_creak`、`fire_ignite`、`fire_poke`、`talisman_hum`、`levitate_whoosh`、`float_settle`、`star_chime`）与冷/暖/阳台三态环境音（`cabin_cold`、`cabin_warm` 炉火噼啪、`balcony_night`） |
| `src/game/v4Act7World.ts` | 补充 V5.6A 木屋失控施法回忆条，同时保留旧存档 `cabinCakeOutcome` 兼容读取 |
| `src/types.ts` / `src/styles/main.css` | 扩展 V5.6A 存档检查点字段（`cabinV56aStage`、`cabinV56aTalismanDried`、`cabinV56aSpellDone`）与 `.v56a-*` / `.is-stardust-handoff` 样式 |
| `tools/process_v56a_assets.py` | V5.6A 3D 动作图集 `#00FF00` BFS 绿幕抠像、去绿边、质心脚底基线对齐与冷暖底图对齐管线 |
| `tools/verify_v56a_cabin.py` | 完整 Playwright 自动化 E2E + 直接救企鹅路径 + 旧存档迁移 + 横屏默片 + SwiftShader WebGL2 第五/六幕视觉回归脚本 |
| `docs/V56A_ASSET_MANIFEST.json` / `docs/V56A_IMAGE_PROMPTS.md` | 本轮 3D 资产清单与 2 项受生图额度限制延后的可选升级资产提示词 |

---

## 2. 实际新增美术资产

- **3 套全新 Pixar-3D 主角木屋动作序列（共 24 帧透明 WebP，经 BFS 抠像、去溢色与基线对齐）**：
  - `public/assets/v56a/penguin_cabin/01..08.webp`（烤肚皮、探头看符、震惊起飞、左右扑腾挣扎、向下伸翅求救、平安落地松气、指窗外星光）
  - `public/assets/v56a/rabbit_cabin/01..08.webp`（拍雪、挥袖点火、压符角、掐诀施法、扶镜淡定、大笑看飞企鹅、发懵环顾、双掌引星尘）
  - `public/assets/v56a/piggy_cabin/01..08.webp`（左右抖雪、熟睡、翻身睡、抬头偷瞥、睡着漂浮、打哈欠醒来、困倦小跑）
- **像素对齐冷暖木屋双底图**：
  - `public/assets/v56a/cabin/cabin_bg_cold.webp`、`public/assets/v56a/cabin/cabin_bg_warm.webp`（1440×810，冷暖家具零位移对齐）
- **7 件可漂浮独立 3D 道具（透明 WebP）**：
  - `public/assets/v56a/props/prop_teacup.webp`、`prop_kettle.webp`、`prop_coaster.webp`、`prop_snowglobe.webp`、`prop_ticket.webp`、`prop_hat.webp`（取自项目现成 3D Pixar 资产）+ `prop_cushion.webp`（取自木屋北欧红格织物纹理并经 3D 球面立体着色）。
- **阳台与夜空**：直接复用现有 `public/assets/journey_alps.jpg`，与第五幕 `MiracleParticles3DEngine` 背景 100% 空间一致。

---

## 3. 实际测试环境、方法与结果

- **测试方式**：生产包（`npm run build`，`tsc && vite build` 0 错）+ 本地 `vite preview` + Python Playwright Headless Chromium。
  - **竖屏主线 E2E**：`390×844`（DPR=2 / DPR=1），真实鼠标点击/按住/拖拽手势驱动。
  - **横屏默片验证**：`844×390`（DPR=2）+ `?v56aSilent=1`（隐藏全部台词与提示 UI）。
  - **第五至六幕 WebGL2 回归**：Headless Chromium + ANGLE SwiftShader (`--use-gl=angle --use-angle=swiftshader --enable-webgl`)，与未修改基线 `ba270d3` 同条件并排截图对照。
- **自动化验证结果（12/12 项全通过，0 `pageerror`，0 静态告警）**：
  - `T00_act3_to_act4_handoff`: **PASS**（第三幕观光列车自然衔接第四幕木屋）
  - `T01_arrival_cold_cabin`: **PASS**（冷色调未点火入屋、真实走位）
  - `T02_fireplace_warm_spread`: **PASS**（点火后暖光由壁炉扩散至全屋，窗面自然起雾）
  - `T03_free_explore_optional`: **PASS**（壁炉拨火、擦窗除雾、角色互动均自由可选；仅烘干亲笔符推进主线）
  - `T04_d1_free_draw`: **PASS**（自由划动起诀施法，不强制画特定字形）
  - `T05_d2_stabilize_penguin_fly`: **PASS**（长按/拖稳狂转符纸 -> 能量流转移至谭企鹅 -> 企鹅真实起飞）
  - `T06_d3_rescue_attempts_and_weightless`: **PASS**（戳小红猪、下拉企鹅触发 1 次喜剧反弹回浮并显现符企鹅能量线，拖符靠近企鹅成功解救 -> 紧接着全屋 6 件物件与熟睡小红猪连软垫一同失重漂浮）
  - `T07_d4_guide_starlight_settle`: **PASS**（企鹅主动看窗指星光并走向阳台门协助 -> 引导星尘流向阳台 -> 全屋漂浮物平稳归位）
  - `T08_balcony_to_existing_galaxy_and_act6`: **PASS**（推阳台门 -> 走上雪夜阳台 -> 轻触保留旅途痕迹的亲笔符 -> 边缘先化为星尘 -> 无缝承接现有 WebGL2 银河 -> 星座 -> 圣诞树 -> 礼盒 -> 第六幕山谷花开 -> 圣诞来信 -> 第七幕终景）
  - `T09_d3_direct_success_and_idempotency`: **PASS**（D3 不必先失败，直接点击符纸->点击企鹅即可一次成功，且快速连点幂等无报错）
  - `T10_legacy_cake_blank_talisman_and_act7_compat`: **PASS**（旧版蛋糕阶段存档安全映射至 `cabin_explore`，旧版已完成蛋糕存档映射至 `balcony_door`，零画符空白符纸不报错，已通关第七幕存档绝不被重置）
  - `T11_landscape_and_silent_mode`: **PASS**（`844×390` 横屏与 `?v56aSilent=1` 纯默片构图清晰可读）

---

## 4. 质量关口与强制验收核对

| 关口 | 状态 | 实测说明 |
|---|---|---|
| 关口 A（木屋美术） | **通过** | 冷暖双底图无家具位移；24 帧全新 3D 主角动作无绿边/无方框；竖屏 `390×844` 与横屏 `844×390` 构图完整、脚底接地阴影与深度合理 |
| 关口 B（核心玩法） | **通过** | D1 自由起诀、D2 按住稳符、D3 自由试错/直接救企鹅、D4 顺星尘引流四段机制显著区分；能量转移流清晰；操作期镜头锁定 |
| 关口 C（剧情演出） | **通过** | 入屋抖雪、企鹅烤肚皮/指星光/帮开门、小红猪熟睡漂浮、无 Emoji 短对白及 `?v56aSilent=1` 默片均可顺畅读懂因果与笑点 |
| 关口 D（转场回归） | **通过** | 阳台星尘无缝进入原 WebGL2 银河；基线 `ba270d3` 与 V5.6A 同条件 5 列对照（银河、星座、圣诞树、礼盒、第六幕山谷花开）零视觉退化，第六幕圣诞来信（388 字完整保留）与第七幕终景通达无错 |

---

## 5. 诚实边界说明与已知限制

1. **基线仓库无“雪球大战”模块**：经核查当前仓库全部分支（`main`、`feat/v5-4-teleport-la`、`feat/v5-5-swiss-train`、`qa/webgl-visual-qa`），当前实际第三幕终点为 V5.5 瑞士观光列车（`cabin_handoff`），尚无独立的雪球大战小游戏。本轮严格按方案未动第三幕，保留列车->雪夜木屋外景入屋衔接，并在 `V4Act4Options` 预留 `entrySource?: 'train' | 'snowball'` 接入点，待后续雪仗落地后可直接挂载。
2. **测试环境限制**：本轮视觉与交互验收均在 Linux 远端容器的 Headless Chromium（WebGL2 使用 ANGLE SwiftShader 软件渲染）中以等效触控/指针事件完成，**尚未在物理 iOS Safari / Android 手机真机上做实机手势与音频输出测试**，也未录制 MP4 视频（以 19 帧关键节点截图 + 12 格分镜总表 + 5 列新旧对比图作为视觉证据）。
3. **2 项可选升级资产因生图模型配额延后**：本轮在生成完 3 套核心主角 3D 动作图集（24 帧）后，`gemini-nano-banana-3` 触发 5 小时配额上限（`resource_exhausted`）。剩余 2 项可选升级资产（`v56a_cabin_props` 独立木屋 6 件套道具图集、`v56a_cabin_door_ext` 专用木屋正门外景图）当前已用项目现成 3D Pixar 道具 + 织物球面软垫 + 雪夜外景推进镜头完整跑通；对应复制即用提示词已写入 `docs/V56A_IMAGE_PROMPTS.md`，补图后运行 `python3 tools/process_v56a_assets.py` 即可零代码替换。

---

## 6. 留待后续轮次（本轮刻意未实施）

- **第二轮**：大仙星座专项优化（3D 点云 / 高精度图像粒子化 / 2.5D 分层方案对比），保持银河、圣诞树、礼盒既有高水准。
- **第三轮**：花开的阿尔卑斯山专项美术重做与同地点冬春演出。
- **第四轮**：真机 iOS / Android 全流程实玩、音频平衡、性能与圣诞正式交付验收。
