# V5.6A 雪夜木屋与失控施法 · 3D 美术资产状态与生图提示词清单

> 适用范围：`Daxian_V5_6A_Cabin_Production_Plan_FINAL.md`（木屋室内、角色补帧、可漂浮独立道具、门口衔接外景与阳台）。  
> **当前进度**：
> - ✅ **3 套核心主角木屋动作序列图集（共 24 帧 Pixar 3D RGBA WebP）已生成并通过绿幕抠像与基线校准**：
>   - `public/assets/v56a/penguin_cabin/01..08.webp`（谭企鹅烤肚皮、好奇看符、失重起飞、左右倾斜扑腾挣扎、向下伸翅求救、平安落地、指星）
>   - `public/assets/v56a/rabbit_cabin/01..08.webp`（大仙进门拍雪、挥袖点火、压符角、掐诀施法、扶镜淡定、大笑看飞企鹅、发懵环顾、双掌引星尘）
>   - `public/assets/v56a/piggy_cabin/01..08.webp`（小红猪左右抖雪、熟睡、翻身睡、抬头偷瞥、睡着漂浮、打哈欠醒来、困倦小跑跟向阳台）
> - ✅ **冷暖像素对齐木屋双底图已校准**：`public/assets/v56a/cabin/cabin_bg_cold.webp`（冷蓝灰未点火）与 `cabin_bg_warm.webp`（暖金炉火，与冷版家具零位移严格对齐）。
> - ✅ **阳台与雪夜外景**：复用已验收的 `public/assets/journey_alps.jpg`（雪夜木屋阳台栏杆、暖光提灯、阿尔卑斯雪峰与月色，与第五幕粒子银河背景 100% 空间连续无断层）。
> - ⏳ **以下 2 项因生图模型 `gemini-nano-banana-3` 触发 5 小时额度上限，当前已采用项目内 6 件现成 3D Pixar 道具（热茶杯、热饮壶、木杯垫、雪花球、复古车票、道士帽）+ 取自木屋桌旗布料的 3D 球面着色软垫跑通全流程；额度恢复或外部生图后，直接将原图放入 `daxian-live/generated_images_v56a/` 并运行 `python3 tools/process_v56a_assets.py` 即可一键替换**：
>   1. `v56a_cabin_props`（独立可漂浮生活道具 3×2 图集）
>   2. `v56a_cabin_door_ext`（雪夜木屋外景正门匹配剪辑图）

---

## 0. 全局生图规范（与 V5.4 / V5.5 保持统一）

- **画风基准**：精致电影级 3D 卡通渲染，严格匹配 `alps_cabin_lit.jpg` 的木纹厚度、体积暖光与软阴影。
- **严禁事项**：无 UI、无文字、无水印、无编号、无网格线、无边框、禁止 2D 扁平贴纸感。
- **绿幕规范（标注 `#00FF00`）**：背景为纯平纯亮荧光绿 `#00FF00`（无地面、无阴影、无渐变），主体物件严禁使用荧光绿或翠绿色。

---

## 待补生图提示词（2 项可选升级资产）

### 1. `v56a_cabin_props`（独立可漂浮木屋生活物件 3×2 图集）
- **画幅**：`16:9`（`3 列 × 2 行` 6 格）｜ **背景**：`#00FF00` 荧光绿抠像
- **参考图**：`daxian-live/public/assets/alps/alps_cabin_lit.jpg`
- **保存路径**：`daxian-live/generated_images_v56a/v56a_cabin_props.png`（运行 `python3 tools/process_v56a_assets.py` 自动切为 `public/assets/v56a/props/*.webp`）
- **提示词**：
```text
精致的电影级 3D 卡通渲染独立木屋室内生活小物件图集，暖黄炉火高光与自然材质厚度，严格延续附图阿尔卑斯木屋的美术质感。纯平纯亮荧光绿 #00FF00 纯色背景，严格 3 列 × 2 行整齐排布 6 个互不粘连的独立立体道具（每件周围留宽裕纯绿空白，无投影、无桌面、无地面、无文字、无网格线、无边框、禁止任何绿色材质或装饰）：第1行左 一只蓬松柔软的酒红与米白北欧格子绒布圆软垫（适合小猪趴在上面睡觉与一起漂浮）；第1行中 一只温润复古奶白色陶瓷热茶杯配木托碟（杯中微有暖茶色）；第1行右 一本略微翻开的复古深棕皮面精装厚书（泛黄纸页、烫金星纹封面）；第2行左 一顶红白北欧提花粗毛线冬日绒球毛线帽；第2行中 一盏精致小巧的复古黄铜雪夜提灯（暖黄微光）；第2行右 一把复古熟铁带木柄的壁炉拨火勾。每件轮廓清晰完整、立体圆润。
```

### 2. `v56a_cabin_door_ext`（雪夜木屋正门外景 · 返程匹配剪辑用）
- **画幅**：`16:9` ｜ **背景**：不透明雪夜外景
- **参考图**：`daxian-live/public/assets/alps/alps_cabin_unlit.jpg` + `daxian-live/public/assets/v55/train/train_exterior_night.webp`
- **保存路径**：`daxian-live/generated_images_v56a/v56a_cabin_door_ext.png`（运行 `python3 tools/process_v56a_assets.py` 自动转为 `public/assets/v56a/cabin/cabin_door_ext.webp`）
- **提示词**：
```text
精致的电影级 3D 卡通动画电影外景空景（横向 16:9），严格延续附图阿尔卑斯木屋的原木石砌建筑质感与冷蓝冬夜雪光：近中景是一座积雪厚重的瑞士阿尔卑斯木屋外廊与厚实弧顶木门，门框带复古熟铁合页与小格子窗玻璃（室内暂时未点火，仅透出一丝冷蓝微光），木阶前积着松软白雪，檐下挂着一盏微弱暖黄小廊灯与少量松霜，远景隐约可见被月光照亮的银白阿尔卑斯雪峰与零星飘雪。画面下方留出开阔积雪门廊与踏步空地，方便大仙兔、谭企鹅、小红猪抖雪推门进屋。无人物、无动物、无文字、无 UI、无水印或边框。
```

---

## 已生成并入库的 3 套核心角色图集（备案）

1. **`v56a_penguin_cabin`**（参考 `docs/v55_refs/ref_penguin.png`）→ `public/assets/v56a/penguin_cabin/01..08.webp`
2. **`v56a_rabbit_cabin`**（参考 `docs/v55_refs/ref_daxian.png`）→ `public/assets/v56a/rabbit_cabin/01..08.webp`
3. **`v56a_piggy_cabin`**（参考 `docs/v55_refs/ref_piggy.png`）→ `public/assets/v56a/piggy_cabin/01..08.webp`
