# 《笑死了大仙 · 2026 圣诞特别直播间》VNext 补全生图提示词清单

> **说明**：本轮开发已实际调用生图模型完成并接入 **3 张第四幕谭道友正面盲猜 3D 揭晓图**（`tan_blind_sweet_potato.jpg`、`tan_blind_spin_pen.jpg`、`tan_blind_milk_tea.jpg`），随后生图工具触达调用额度上限。所有剩余阻断级视觉缺口已通过既有高质量 3D 资产（`tan_placeholder.jpg`、`fish_{red,white,green,blue}.jpg`、`v4/ref_piggy.png`、`studio_bg_cutout.png`、`v54/pig_run.png`、`alps/cake_whole.png`）与 [`tools/prepare_vnext_assets.py`](../tools/prepare_vnext_assets.py) 精细分离/重光完成实装，**无任何低质占位图或简陋矢量凑数**。
>
> 以下整理了所有**可选精修升级资产**的完整生图提示词、参考图与直接替换路径。额度恢复后可直接按图替换，无需修改游戏逻辑（或仅在 `src/game/assets.ts` 中将对应 URL 指向新图即可）。

---

## 统一风格基调（所有提示词共用）

- **画风**：精致电影感 3D 卡通渲染（Pixar / Illumination 级质感），温暖柔和的室内圣诞暖黄灯光与窗外冷蓝雪夜形成冷暖对比，细腻布料毛绒/陶瓷/木纹材质，轻微景深虚化，无任何文字、水印或 UI 边框。
- **角色一致性硬约束**：
  - **大仙**：严格参考 `大仙兔角色标准设定图.png` + `宣传海报.jpeg`（白色长耳兔、略凸大眼带一丝癫狂喜感、棕色粗框大眼镜、两颗标志性门牙、吐舌荒诞表情、黑色道士帽配太极标识、黑金镶边道袍）。严禁画成普通软萌小兔。
  - **谭道友（直播连麦人类形象）**：严格参考 `public/assets/tan_placeholder.jpg`（年轻戴眼镜男生、微卷黑发、冬季针织毛衣、书房暖光质感）。
  - **小红猪 / 柠檬猪**：严格参考 `public/assets/v4/ref_piggy.png`（圆滚滚小猪、酷炫墨镜、精致 3D 绒面/软胶质感）。

---

## 1. 奇怪礼物盲猜支线立绘

- **目标替换路径**：`public/assets/callers/gift_box_caller.jpg`
- **尺寸 / 比例**：`720×960`（3:4 竖图，不透明 JPG）
- **接入位置**：`src/game/assets.ts` → `ASSETS.callers.gift_box`
- **Prompt**：
  > Cozy Pixar-style 3D stylized animated portrait of a cheerful young woman in her early 20s sitting in a warm Christmas bedroom on a video call, wearing a cream cable-knit sweater and a tiny festive reindeer hairclip. She is holding a quirky oversized kraft-paper wrapped Christmas mystery parcel tied with a bright red ribbon up near her ear, shaking it curiously with wide amused eyes and a playful smile. Warm fairy lights, a mini tabletop Christmas tree, and a snowy night window glowing softly behind her. Cinematic warm tungsten key light and cool snowy rim light, rich wool and paper textures, shallow depth of field, 3:4 vertical portrait framing, no text, no UI overlay, no watermark.

---

## 2. 二选一占卜支线立绘

- **目标替换路径**：`public/assets/callers/choice_divine_caller.jpg`
- **尺寸 / 比例**：`720×960`（3:4 竖图，不透明 JPG）
- **接入位置**：`src/game/assets.ts` → `ASSETS.callers.choice_divine`
- **Prompt**：
  > Cozy Pixar-style 3D stylized animated portrait of a funny indecisive young man in his early 20s on a Christmas Eve livestream video call, wearing a forest-green hoodie and round thin glasses, tilting his head with both palms raised like a human balance scale in comedic dilemma. Background shows a cozy apartment living room with warm yellow floor lamp, a steaming hotpot brochure on the desk, Christmas garland, and gentle snow outside a night window. Warm-cool cinematic lighting, expressive animated face, 3:4 vertical portrait framing, clean composition with no text or watermark.

---

## 3. 反向猜大仙支线立绘

- **目标替换路径**：`public/assets/callers/reverse_quiz_caller.jpg`
- **尺寸 / 比例**：`720×960`（3:4 竖图，不透明 JPG）
- **接入位置**：`src/game/assets.ts` → `ASSETS.callers.reverse_quiz`
- **Prompt**：
  > Cozy Pixar-style 3D stylized animated portrait of a witty playful young viewer in his 20s on a Christmas Eve video call, wearing a mustard-yellow knit beanie and burgundy fleece jacket, leaning slightly toward the camera with a mischievous detective grin and holding a tiny toy magnifying glass near one eye as if trying to outguess the host. Cozy study background with glowing warm fairy lights, vinyl records, and snow falling outside a dark window. Rich 3D animation textures, soft cinematic depth of field, 3:4 vertical framing, no text, no watermark.

---

## 4. 大仙兔表情差分立绘（可选升级）

- **参考图**：`大仙兔角色标准设定图.png`、`public/assets/daxian_cutout.png`
- **目标替换路径**：
  - `public/assets/daxian_expr_smug.png`（推眼镜得意）
  - `public/assets/daxian_expr_shock.png`（被拆台震惊瞪大眼）
  - `public/assets/daxian_expr_divine.png`（掐指施法唤雪）
  - `public/assets/daxian_expr_laugh.png`（嘴硬大笑吐舌）
- **尺寸 / 比例**：`768×1024` 透明底 PNG（与 `daxian_cutout.png` 保持完全一致的头部位置、肩宽与黑金道袍剪裁）
- **Prompt（以 `smug` 为模板，其余仅替换括号内神态与手势）**：
  > Keep exact character identity, head proportion, tall white rabbit ears, bulging comical expressive eyes, thick brown square glasses, two prominent buck teeth, black Taoist cap with gold Taiji emblem, and black-and-gold embroidered Taoist robe from the reference image. Pose and expression: [smug confident grin while pushing up the thick brown glasses with one white paw, slight theatrical glint on the lens / shocked wide-eyed jaw-drop with glasses slightly askew / mystical focused eyes with one paw raised in a playful Taoist finger-seal spell gesture and faint warm golden sparkles / laughing mischievously with signature goofy tongue sticking out]. Isolated on solid pure transparent background (alpha channel), clean crisp silhouette, warm studio rim lighting matching the Christmas broadcast room, Pixar-level 3D render, no text, no watermark.

---

## 5. 小红猪叼饺子透明特写（可选升级）

- **参考图**：`public/assets/v4/ref_piggy.png`、`public/assets/prop_piggy_red.png`
- **目标替换路径**：`public/assets/prop_piggy_dumpling_bite.png`
- **尺寸 / 比例**：`320×320` 透明底 PNG
- **接入位置**：`src/engine/puppet.ts`（`triggerPiggyStealDumpling` 叼饺子逃跑阶段）
- **Prompt**：
  > Keep exact character design of the cute chubby rosy-red 3D cartoon pig wearing cool dark sunglasses from the reference image. Mid-stride mischievous running pose in side-three-quarter view, holding a plump steaming white Chinese dumpling tightly in its mouth with tiny happy cheek puffs. Warm Christmas studio lighting, crisp Pixar 3D plush-vinyl material finish, isolated cleanly on transparent background, centered 1:1 square framing, no text, no ground shadow baked in.

---

## 6. 谭道友震惊 / 讨价还价变体（可选升级）

- **参考图**：`public/assets/tan_placeholder.jpg`
- **目标替换路径**：`public/assets/callers/tan_shocked_bargain.jpg`
- **尺寸 / 比例**：`720×960`（3:4 竖图，不透明 JPG）
- **接入位置**：`src/engine/callerCam.ts`（当 `caller.mood === 'shocked'` 且为谭道友连麦时切换）
- **Prompt**：
  > Keep exact character appearance, messy dark hair, glasses, face shape, and dark olive winter knit sweater from the reference portrait of Tan Daoyou. He is sitting in his warm Christmas study on a video call, looking hilariously caught off-guard and mildly flustered with raised eyebrows and both hands held up defensively as if bargaining over a fine. Same cozy warm desk lamp, bookshelf, and snowy night window background as the reference portrait. Pixar-style 3D animated rendering, 3:4 vertical framing, no text, no watermark.
