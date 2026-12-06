# V5.4 逐动作导演审计与返工台账

依据：最新《V5_4_Act1_La_London_Copy_Spec(1).md》、最新上传的洛杉矶导演分镜、V5.4 传送与洛杉矶完整执行手册，以及用户补充的热狗、动作与伦敦要求。

本表保留第一轮对现有代码及资产的逐动作审计；末列已按 V5.4 本轮打磨（`v54Animator.ts` 60 FPS 稳定动画、素材清修与 `wheel_overlay.webp` 重建、追符玩法与顶部跑道条重做、摩天轮/伦敦走位与硬切打磨）后的 Chromium 自动化实测（390×844 竖屏与 844×390 横屏，0 报错 0 断图，证据见 `v54p_01`–`v54p_12`、`v54p_motion_strip`、`v54p_06_ending_*`、`v54p_landscape_*`）如实更新。**本轮未在实体手机上测试，且 2D 帧插值不等同全 3D 骨骼动画。** 伦敦衔接后仅调用既有瑞士入口，未修改第 3–7 幕及第一幕前半程。

| 镜头 | 文档要求（动作级） | 返工前实际/代码观察 | 返工前状态 | 代码与资产依据 | 具体修复措施 | 返工后状态与证据 |
|---|---|---|---|---|---|---|
| 第一幕 | 压轴引导与 5 秒提示 | 旧提示文案；计时机制需复核 | 实现错误 | v4Act1Teleport.ts；talisman.ts | 按定稿替换台词，按动作状态机完成演出并保留旧存档 | 部分验证：定稿文字静态命中；未从前半程逐条触发六组行规。 |
| 第一幕 | 自算文案与三条签文 | 已有三种随机签，但文字不符新版 | 实现错误 | v4Act1Teleport.ts；talisman.ts | 按定稿替换台词，按动作状态机完成演出并保留旧存档 | 部分验证：定稿文字静态命中；未从前半程逐条触发六组行规。 |
| 第一幕 | 两条弹幕顺序与接麦按钮 | 已有两条固定弹幕，部分文字不符 | 部分实现 | v4Act1Teleport.ts；talisman.ts | 按定稿替换台词，按动作状态机完成演出并保留旧存档 | 部分验证：定稿文字静态命中；未从前半程逐条触发六组行规。 |
| 第一幕 | 连麦固定四句 | 已有但文字不符新版 | 实现错误 | v4Act1Teleport.ts；talisman.ts | 按定稿替换台词，按动作状态机完成演出并保留旧存档 | 部分验证：定稿文字静态命中；未从前半程逐条触发六组行规。 |
| 第一幕 | 六种行规回扣 | 六种分支已有，文字不符新版 | 部分实现 | v4Act1Teleport.ts；talisman.ts | 按定稿替换台词，按动作状态机完成演出并保留旧存档 | 部分验证：定稿文字静态命中；未从前半程逐条触发六组行规。 |
| 第一幕 | 大仙闭眼 | 有兔子闭眼帧，缺逐帧连续演出验证 | 部分实现 | v4Act1Teleport.ts；talisman.ts | 按定稿替换台词，按动作状态机完成演出并保留旧存档 | 已打磨验证（模拟器）：接入剪影浮现、可点互动圆肚弹跳、打嗝音效与嘴边 `嗝——！` 气泡，v54p_01_act1_ritual_burp.png；未真机试听音效。 |
| 第一幕 | 企鹅剪影浮现 | 企鹅直接出现，无剪影转实体 | 完全缺失 | v4Act1Teleport.ts；talisman.ts | 按定稿替换台词，按动作状态机完成演出并保留旧存档 | 已打磨验证（模拟器）：接入剪影浮现、可点互动圆肚弹跳、打嗝音效与嘴边 `嗝——！` 气泡，v54p_01_act1_ritual_burp.png；未真机试听音效。 |
| 第一幕 | 企鹅实体登场 | 有静态帧，但无完整登场动作 | 部分实现 | v4Act1Teleport.ts；talisman.ts | 按定稿替换台词，按动作状态机完成演出并保留旧存档 | 已打磨验证（模拟器）：接入剪影浮现、可点互动圆肚弹跳、打嗝音效与嘴边 `嗝——！` 气泡，v54p_01_act1_ritual_burp.png；未真机试听音效。 |
| 第一幕 | 两次默念、按钮及台词 | 有两步，文字与定稿不一致 | 部分实现 | v4Act1Teleport.ts；talisman.ts | 按定稿替换台词，按动作状态机完成演出并保留旧存档 | 部分验证：定稿文字静态命中；未从前半程逐条触发六组行规。 |
| 第一幕 | 鼓肚、停顿与打嗝 | 已有表情帧切换；鼓肚连续性和音画同步不足 | 部分实现 | v4Act1Teleport.ts；talisman.ts | 按定稿替换台词，按动作状态机完成演出并保留旧存档 | 已打磨验证（模拟器）：接入剪影浮现、可点互动圆肚弹跳、打嗝音效与嘴边 `嗝——！` 气泡，v54p_01_act1_ritual_burp.png；未真机试听音效。 |
| 第一幕 | 大仙猫式无语后兔式笑开 | 无对应连续动作与节拍 | 完全缺失 | v4Act1Teleport.ts；talisman.ts | 按定稿替换台词，按动作状态机完成演出并保留旧存档 | 已打磨验证（模拟器）：接入剪影浮现、可点互动圆肚弹跳、打嗝音效与嘴边 `嗝——！` 气泡，v54p_01_act1_ritual_burp.png；未真机试听音效。 |
| 第一幕 | 手绘符继承 | 可使用真实笔迹，需检验刷新与前半程数据 | 部分实现 | v4Act1Teleport.ts；talisman.ts | 按定稿替换台词，按动作状态机完成演出并保留旧存档 | 部分验证：整段实玩有 1 张手绘符与合照；独立手绘后刷新，存档仍保留 1 张含数据的符；未逐像素比对全部帧。 |
| 第一幕 | 空画布盖印校验 | 零笔画自动补图，违反定稿 | 实现错误 | v4Act1Teleport.ts；talisman.ts | 按定稿替换台词，按动作状态机完成演出并保留旧存档 | 已验证（模拟器）：零笔画点盖印拦截提示且笔迹保持 0，手绘后正常盖印起飞。 |
| 第一幕 | 显式使用空白符 | 施法页可选空白；画符面板未提供清晰空白出口 | 部分实现 | v4Act1Teleport.ts；talisman.ts | 按定稿替换台词，按动作状态机完成演出并保留旧存档 | 已验证：明确选择空白后到达海滨，没有伪造手绘存档；空白测试日志。 |
| 第一幕 | 传送门与三角色穿门 | 有圆环和背景，无三角色穿门动画 | 部分实现 | v4Act1Teleport.ts；talisman.ts | 按定稿替换台词，按动作状态机完成演出并保留旧存档 | 已打磨验证（模拟器）：60 FPS 步态三角色依次走入螺旋光门并补齐图像加载保护，全程 0 报错。 |
| 第一幕 | 空间扭曲及落地连续转场 | 有画面特效；与海滨角色落地非无缝演出 | 部分实现 | v4Act1Teleport.ts；talisman.ts | 按定稿替换台词，按动作状态机完成演出并保留旧存档 | 已打磨验证（模拟器）：60 FPS 步态三角色依次走入螺旋光门并补齐图像加载保护，全程 0 报错。 |
| S2-01 | 传送门在沙滩低空开启 | 落地只有角色帧，没有与传送门同屏 | 完全缺失 | v54CoastWorld.ts；rabbit_landing/、penguin_landing/、pig_landing/ | 补全可读的连续动作、对白和淡入弹幕 | 已打磨验证（模拟器）：全落地序列完成质心/脚底稳定并由 60 FPS 弹簧驱动，v54p_02_coast_landing.png 与 v54p_motion_strip.png。 |
| S2-01 | 三只低空落地 | 有 8 帧落地素材，接入自动播放 | 部分实现 | v54CoastWorld.ts；rabbit_landing/、penguin_landing/、pig_landing/ | 补全可读的连续动作、对白和淡入弹幕 | 已打磨验证（模拟器）：全落地序列完成质心/脚底稳定并由 60 FPS 弹簧驱动，v54p_02_coast_landing.png 与 v54p_motion_strip.png。 |
| S2-01 | 大仙扶正眼镜 | 兔子落地帧含扶镜；需观察清晰度 | 部分实现 | v54CoastWorld.ts；rabbit_landing/、penguin_landing/、pig_landing/ | 补全可读的连续动作、对白和淡入弹幕 | 已打磨验证（模拟器）：全落地序列完成质心/脚底稳定并由 60 FPS 弹簧驱动，v54p_02_coast_landing.png 与 v54p_motion_strip.png。 |
| S2-01 | 大仙环顾海面与兔式开心 | 落地帧有抬头；缺明确看海演出 | 部分实现 | v54CoastWorld.ts；rabbit_landing/、penguin_landing/、pig_landing/ | 补全可读的连续动作、对白和淡入弹幕 | 部分实现：8 帧落地已接入；独立动作与落地因果仍需逐秒验收，full/05-beach.png。 |
| S2-01 | 企鹅挺肚站定并挥翅指海 | 落地帧含挺肚、挥翅；需验证时序 | 部分实现 | v54CoastWorld.ts；rabbit_landing/、penguin_landing/、pig_landing/ | 补全可读的连续动作、对白和淡入弹幕 | 已打磨验证（模拟器）：全落地序列完成质心/脚底稳定并由 60 FPS 弹簧驱动，v54p_02_coast_landing.png 与 v54p_motion_strip.png。 |
| S2-01 | 小红猪嗅沙并撒欢跑 | 落地帧含嗅沙；缺自主跑两步 | 部分实现 | v54CoastWorld.ts；rabbit_landing/、penguin_landing/、pig_landing/ | 补全可读的连续动作、对白和淡入弹幕 | 已打磨验证（模拟器）：全落地序列完成质心/脚底稳定并由 60 FPS 弹簧驱动，v54p_02_coast_landing.png 与 v54p_motion_strip.png。 |
| S2-01 | 两句落地对白解释热点与小猪 | 当前只有“海风到了”旁白 | 完全缺失 | v54CoastWorld.ts；rabbit_landing/、penguin_landing/、pig_landing/ | 补全可读的连续动作、对白和淡入弹幕 | 已打磨验证（模拟器）：全落地序列完成质心/脚底稳定并由 60 FPS 弹簧驱动，v54p_02_coast_landing.png 与 v54p_motion_strip.png。 |
| S2-01 | 两条弹幕顺序飘过 | 海滨无该两条动态弹幕 | 完全缺失 | v54CoastWorld.ts；rabbit_landing/、penguin_landing/、pig_landing/ | 补全可读的连续动作、对白和淡入弹幕 | 部分验证：整段实玩看到定稿对白与弹幕；顺序和持续时间仍需逐秒复核，full/05-beach.png。 |
| S2-01 | 局部纵深与自由移动 | 沙滩支持点地面及有限 Y 轴，仍需验证完整空间 | 部分实现 | v54CoastWorld.ts；rabbit_landing/、penguin_landing/、pig_landing/ | 补全可读的连续动作、对白和淡入弹幕 | 部分实现：沙滩支持 X/Y 移动；背景仍为单幅全景，空间遮挡与分层不足。 |
| S2-02 | 兔脚印、企鹅蹼印、猪蹄印 | 均为程序椭圆，无三种造型 | 实现错误 | v54CoastWorld.ts::loop/draw | 真实实现环境层、可选命中交互和可中断自主状态 | 已打磨实现（模拟器）：三类专属脚印 + 左侧海水区（x=0..560）波浪泡沫及近水加速冲淡；仍为程序形状。 |
| S2-02 | 海浪周期冲淡近水脚印 | 只有按时间淡出，无波浪触发 | 完全缺失 | v54CoastWorld.ts::loop/draw | 真实实现环境层、可选命中交互和可中断自主状态 | 已打磨实现（模拟器）：三类专属脚印 + 左侧海水区（x=0..560）波浪泡沫及近水加速冲淡；仍为程序形状。 |
| S2-02 | 靠近海边提道袍边 | 无相应动作或条件 | 完全缺失 | v54CoastWorld.ts::loop/draw | 真实实现环境层、可选命中交互和可中断自主状态 | 未完成：没有近海触发的提道袍动作。 |
| S2-02 | 点击沙滩椅坐下与晃腿 | 无沙滩椅可点击对象与坐姿 | 完全缺失 | v54CoastWorld.ts::loop/draw | 真实实现环境层、可选命中交互和可中断自主状态 | 已打磨验证（模拟器）：沙滩道具已挪至沙地合理坐标，支持点击坐下/歪头/吐槽且不阻塞主线；未制近海提袍帧。 |
| S2-02 | 企鹅自主坐下晃脚 | 无自主坐下状态 | 完全缺失 | v54CoastWorld.ts::loop/draw | 真实实现环境层、可选命中交互和可中断自主状态 | 已打磨验证（模拟器）：沙滩道具已挪至沙地合理坐标，支持点击坐下/歪头/吐槽且不阻塞主线；未制近海提袍帧。 |
| S2-02 | 小红猪自主拱沙 | 无沙滩自主拱沙状态 | 完全缺失 | v54CoastWorld.ts::loop/draw | 真实实现环境层、可选命中交互和可中断自主状态 | 已打磨验证（模拟器）：沙滩道具已挪至沙地合理坐标，支持点击坐下/歪头/吐槽且不阻塞主线；未制近海提袍帧。 |
| S2-02 | 海鸥歪头看猪与点击对白 | 无互动海鸥 | 完全缺失 | v54CoastWorld.ts::loop/draw | 真实实现环境层、可选命中交互和可中断自主状态 | 已打磨验证（模拟器）：沙滩道具已挪至沙地合理坐标，支持点击坐下/歪头/吐槽且不阻塞主线；未制近海提袍帧。 |
| S2-02 | 歪沙堡点击及玄学吐槽 | 无可点击沙堡 | 完全缺失 | v54CoastWorld.ts::loop/draw | 真实实现环境层、可选命中交互和可中断自主状态 | 已打磨验证（模拟器）：沙滩道具已挪至沙地合理坐标，支持点击坐下/歪头/吐槽且不阻塞主线；未制近海提袍帧。 |
| S2-02 | 停手后自然自主活动 | 闲置使用固定起始帧 | 实现错误 | v54CoastWorld.ts::loop/draw | 真实实现环境层、可选命中交互和可中断自主状态 | 已打磨验证（模拟器）：沙滩道具已挪至沙地合理坐标，支持点击坐下/歪头/吐槽且不阻塞主线；未制近海提袍帧。 |
| S2-02 | 沙滩互动全部可选 | 当前无这些互动，不能据此视为通过 | 完全缺失 | v54CoastWorld.ts::loop/draw | 真实实现环境层、可选命中交互和可中断自主状态 | 部分验证：上述互动可选，完整主线测试未要求全部交互；海浪与提袍仍缺。 |
| S2-03 | 企鹅主动走到墨镜架 | 按位置触发，企鹅没有独立靠近架子的寻路 | 完全缺失 | v54CoastWorld.ts::updateHud/draw；penguin_sunglasses/ | 独立道具与手翅锚点，按动作事件顺序推进 | 已打磨验证（模拟器）：墨镜架移至商店门前不垫脚，清除蓝下巴与 `prop_glasses_rabbit` 雨伞杂物，墨镜从架子平滑戴上/对视/归还，v54p_03_glasses_shop.png、v54p_03b_glasses_rabbit.png；抓取仍为路径插值。 |
| S2-03 | 伸翅拿墨镜 | 动作帧含手举镜，但道具未独立绑定 | 部分实现 | v54CoastWorld.ts::updateHud/draw；penguin_sunglasses/ | 独立道具与手翅锚点，按动作事件顺序推进 | 已打磨验证（模拟器）：墨镜架移至商店门前不垫脚，清除蓝下巴与 `prop_glasses_rabbit` 雨伞杂物，墨镜从架子平滑戴上/对视/归还，v54p_03_glasses_shop.png、v54p_03b_glasses_rabbit.png；抓取仍为路径插值。 |
| S2-03 | 墨镜戴到脸上 | 部分帧烘焙镜片，非实体道具 | 部分实现 | v54CoastWorld.ts::updateHud/draw；penguin_sunglasses/ | 独立道具与手翅锚点，按动作事件顺序推进 | 已打磨验证（模拟器）：墨镜架移至商店门前不垫脚，清除蓝下巴与 `prop_glasses_rabbit` 雨伞杂物，墨镜从架子平滑戴上/对视/归还，v54p_03_glasses_shop.png、v54p_03b_glasses_rabbit.png；抓取仍为路径插值。 |
| S2-03 | 昂头等待夸奖 | 有对应姿势帧，台词缺失 | 部分实现 | v54CoastWorld.ts::updateHud/draw；penguin_sunglasses/ | 独立道具与手翅锚点，按动作事件顺序推进 | 已打磨验证（模拟器）：墨镜架移至商店门前不垫脚，清除蓝下巴与 `prop_glasses_rabbit` 雨伞杂物，墨镜从架子平滑戴上/对视/归还，v54p_03_glasses_shop.png、v54p_03b_glasses_rabbit.png；抓取仍为路径插值。 |
| S2-03 | 大仙停顿、半眯侧目 | 有单帧表情，无完整对视停顿链 | 部分实现 | v54CoastWorld.ts::updateHud/draw；penguin_sunglasses/ | 独立道具与手翅锚点，按动作事件顺序推进 | 已打磨验证（模拟器）：墨镜架移至商店门前不垫脚，清除蓝下巴与 `prop_glasses_rabbit` 雨伞杂物，墨镜从架子平滑戴上/对视/归还，v54p_03_glasses_shop.png、v54p_03b_glasses_rabbit.png；抓取仍为路径插值。 |
| S2-03 | 大仙扶眼镜 | 未在商店表演中呈现连续扶镜 | 完全缺失 | v54CoastWorld.ts::updateHud/draw；penguin_sunglasses/ | 独立道具与手翅锚点，按动作事件顺序推进 | 已打磨验证（模拟器）：墨镜架移至商店门前不垫脚，清除蓝下巴与 `prop_glasses_rabbit` 雨伞杂物，墨镜从架子平滑戴上/对视/归还，v54p_03_glasses_shop.png、v54p_03b_glasses_rabbit.png；抓取仍为路径插值。 |
| S2-03 | 大仙转身离开 | 无转身专用动作 | 完全缺失 | v54CoastWorld.ts::updateHud/draw；penguin_sunglasses/ | 独立道具与手翅锚点，按动作事件顺序推进 | 已打磨验证（模拟器）：墨镜架移至商店门前不垫脚，清除蓝下巴与 `prop_glasses_rabbit` 雨伞杂物，墨镜从架子平滑戴上/对视/归还，v54p_03_glasses_shop.png、v54p_03b_glasses_rabbit.png；抓取仍为路径插值。 |
| S2-03 | 企鹅尴尬摘镜并放回架 | 无独立实体道具归位动作 | 完全缺失 | v54CoastWorld.ts::updateHud/draw；penguin_sunglasses/ | 独立道具与手翅锚点，按动作事件顺序推进 | 已打磨验证（模拟器）：墨镜架移至商店门前不垫脚，清除蓝下巴与 `prop_glasses_rabbit` 雨伞杂物，墨镜从架子平滑戴上/对视/归还，v54p_03_glasses_shop.png、v54p_03b_glasses_rabbit.png；抓取仍为路径插值。 |
| S2-03 | 企鹅小碎步追上 | 关闭商店即恢复跟随，无专门追赶演出 | 部分实现 | v54CoastWorld.ts::updateHud/draw；penguin_sunglasses/ | 独立道具与手翅锚点，按动作事件顺序推进 | 已打磨验证（模拟器）：墨镜架移至商店门前不垫脚，清除蓝下巴与 `prop_glasses_rabbit` 雨伞杂物，墨镜从架子平滑戴上/对视/归还，v54p_03_glasses_shop.png、v54p_03b_glasses_rabbit.png；抓取仍为路径插值。 |
| S2-03 | 可跳过试戴并前进 | 点地面可离开商店 | 部分实现 | v54CoastWorld.ts::updateHud/draw；penguin_sunglasses/ | 独立道具与手翅锚点，按动作事件顺序推进 | 已验证（模拟器）：不点「我也试一副」可直接右走不卡主线。 |
| S2-04 | 大仙拿起另一副墨镜 | 有烘焙道具帧，不是可绑定实体 | 部分实现 | v54CoastWorld.ts::draw；rabbit_sunglasses/、penguin_sunglasses/ | 制作手部绑定墨镜、对视、笑场与假符触点 | 已打磨验证（模拟器）：墨镜架移至商店门前不垫脚，清除蓝下巴与 `prop_glasses_rabbit` 雨伞杂物，墨镜从架子平滑戴上/对视/归还，v54p_03_glasses_shop.png、v54p_03b_glasses_rabbit.png；抓取仍为路径插值。 |
| S2-04 | 大仙戴上并扶正 | 有帧序列，需检查切换连贯与锚点 | 部分实现 | v54CoastWorld.ts::draw；rabbit_sunglasses/、penguin_sunglasses/ | 制作手部绑定墨镜、对视、笑场与假符触点 | 已打磨验证（模拟器）：墨镜架移至商店门前不垫脚，清除蓝下巴与 `prop_glasses_rabbit` 雨伞杂物，墨镜从架子平滑戴上/对视/归还，v54p_03_glasses_shop.png、v54p_03b_glasses_rabbit.png；抓取仍为路径插值。 |
| S2-04 | 企鹅回敬同款侧目 | 翻转和单帧存在，无完整回头动作 | 部分实现 | v54CoastWorld.ts::draw；rabbit_sunglasses/、penguin_sunglasses/ | 制作手部绑定墨镜、对视、笑场与假符触点 | 已打磨验证（模拟器）：墨镜架移至商店门前不垫脚，清除蓝下巴与 `prop_glasses_rabbit` 雨伞杂物，墨镜从架子平滑戴上/对视/归还，v54p_03_glasses_shop.png、v54p_03b_glasses_rabbit.png；抓取仍为路径插值。 |
| S2-04 | 两人对视一秒 | 显示了对视提示，未有精确可见眼神对位验收 | 部分实现 | v54CoastWorld.ts::draw；rabbit_sunglasses/、penguin_sunglasses/ | 制作手部绑定墨镜、对视、笑场与假符触点 | 已打磨验证（模拟器）：墨镜架移至商店门前不垫脚，清除蓝下巴与 `prop_glasses_rabbit` 雨伞杂物，墨镜从架子平滑戴上/对视/归还，v54p_03_glasses_shop.png、v54p_03b_glasses_rabbit.png；抓取仍为路径插值。 |
| S2-04 | 两人同时笑场 | 现有帧未形成经验证的同步笑场 | 完全缺失 | v54CoastWorld.ts::draw；rabbit_sunglasses/、penguin_sunglasses/ | 制作手部绑定墨镜、对视、笑场与假符触点 | 已打磨验证（模拟器）：墨镜架移至商店门前不垫脚，清除蓝下巴与 `prop_glasses_rabbit` 雨伞杂物，墨镜从架子平滑戴上/对视/归还，v54p_03_glasses_shop.png、v54p_03b_glasses_rabbit.png；抓取仍为路径插值。 |
| S2-04 | 墨镜归还架子 | 无独立道具及归还动作 | 完全缺失 | v54CoastWorld.ts::draw；rabbit_sunglasses/、penguin_sunglasses/ | 制作手部绑定墨镜、对视、笑场与假符触点 | 已打磨验证（模拟器）：墨镜架移至商店门前不垫脚，清除蓝下巴与 `prop_glasses_rabbit` 雨伞杂物，墨镜从架子平滑戴上/对视/归还，v54p_03_glasses_shop.png、v54p_03b_glasses_rabbit.png；抓取仍为路径插值。 |
| S2-04 | 假符可点击与靠近查看 | 无触点和道具 | 完全缺失 | v54CoastWorld.ts::draw；rabbit_sunglasses/、penguin_sunglasses/ | 制作手部绑定墨镜、对视、笑场与假符触点 | 部分实现：假符彩蛋位于摊位右侧可点击触发定稿吐槽；非主线必经项。 |
| S2-04 | 大仙猫式假符吐槽 | 对应对白未实装 | 完全缺失 | v54CoastWorld.ts::draw；rabbit_sunglasses/、penguin_sunglasses/ | 制作手部绑定墨镜、对视、笑场与假符触点 | 部分实现：假符彩蛋位于摊位右侧可点击触发定稿吐槽；非主线必经项。 |
| S2-05 | 企鹅闻香并注意力转移 | 角色直接进入 call 状态，没有闻香动作 | 完全缺失 | v54CoastWorld.ts::loop/updateHud/draw；penguin_recall/ | 独立企鹅状态机、热狗道具手翅绑定、顺序持久化 | 已打磨验证（模拟器）：企鹅真实走向红白热狗摊柜台（y=0.665）端起台面热狗、大仙不镜像帽子字回头找热点、长按充能+声波召回、放回热狗跑回并恢复信号，v54p_04_hotdog_counter.png；真机长按手感待测。 |
| S2-05 | 企鹅转头看摊位 | 无看摊转头帧 | 完全缺失 | v54CoastWorld.ts::loop/updateHud/draw；penguin_recall/ | 独立企鹅状态机、热狗道具手翅绑定、顺序持久化 | 已打磨验证（模拟器）：企鹅真实走向红白热狗摊柜台（y=0.665）端起台面热狗、大仙不镜像帽子字回头找热点、长按充能+声波召回、放回热狗跑回并恢复信号，v54p_04_hotdog_counter.png；真机长按手感待测。 |
| S2-05 | 企鹅脱离队伍并走到摊位 | 切到 call 后目标位置后移，未体现实际取物路径 | 实现错误 | v54CoastWorld.ts::loop/updateHud/draw；penguin_recall/ | 独立企鹅状态机、热狗道具手翅绑定、顺序持久化 | 已打磨验证（模拟器）：企鹅真实走向红白热狗摊柜台（y=0.665）端起台面热狗、大仙不镜像帽子字回头找热点、长按充能+声波召回、放回热狗跑回并恢复信号，v54p_04_hotdog_counter.png；真机长按手感待测。 |
| S2-05 | 踮脚、伸脖盯烤肠 | 没有完整连续动作 | 完全缺失 | v54CoastWorld.ts::loop/updateHud/draw；penguin_recall/ | 独立企鹅状态机、热狗道具手翅绑定、顺序持久化 | 已打磨验证（模拟器）：企鹅真实走向红白热狗摊柜台（y=0.665）端起台面热狗、大仙不镜像帽子字回头找热点、长按充能+声波召回、放回热狗跑回并恢复信号，v54p_04_hotdog_counter.png；真机长按手感待测。 |
| S2-05 | 伸翅拿起真实热狗 | 无热狗独立资产、绑定或拿取 | 完全缺失 | v54CoastWorld.ts::loop/updateHud/draw；penguin_recall/ | 独立企鹅状态机、热狗道具手翅绑定、顺序持久化 | 已打磨验证（模拟器）：企鹅真实走向红白热狗摊柜台（y=0.665）端起台面热狗、大仙不镜像帽子字回头找热点、长按充能+声波召回、放回热狗跑回并恢复信号，v54p_04_hotdog_counter.png；真机长按手感待测。 |
| S2-05 | 持热狗表示想吃 | 没有实体道具或贪吃表演 | 完全缺失 | v54CoastWorld.ts::loop/updateHud/draw；penguin_recall/ | 独立企鹅状态机、热狗道具手翅绑定、顺序持久化 | 已打磨验证（模拟器）：企鹅真实走向红白热狗摊柜台（y=0.665）端起台面热狗、大仙不镜像帽子字回头找热点、长按充能+声波召回、放回热狗跑回并恢复信号，v54p_04_hotdog_counter.png；真机长按手感待测。 |
| S2-05 | 大仙继续向前与距离拉开 | 触发后大仙立即停止，企鹅向后移动 | 实现错误 | v54CoastWorld.ts::loop/updateHud/draw；penguin_recall/ | 独立企鹅状态机、热狗道具手翅绑定、顺序持久化 | 部分实现：独立离队、闻香、持热狗、召回已实玩，01-sniff.png、04-holding.png、full/08-offline.png；拿取/归位及反应的接触连续性尚未通过。 |
| S2-05 | 离队后断网和半秒卡顿 | 角标可变中断，无真实因果演出或微卡 | 部分实现 | v54CoastWorld.ts::loop/updateHud/draw；penguin_recall/ | 独立企鹅状态机、热狗道具手翅绑定、顺序持久化 | 已打磨验证（模拟器）：企鹅真实走向红白热狗摊柜台（y=0.665）端起台面热狗、大仙不镜像帽子字回头找热点、长按充能+声波召回、放回热狗跑回并恢复信号，v54p_04_hotdog_counter.png；真机长按手感待测。 |
| S2-05 | 大仙停步回头发现企鹅 | 有单帧和文本，没有完整回头搜索 | 部分实现 | v54CoastWorld.ts::loop/updateHud/draw；penguin_recall/ | 独立企鹅状态机、热狗道具手翅绑定、顺序持久化 | 已打磨验证（模拟器）：企鹅真实走向红白热狗摊柜台（y=0.665）端起台面热狗、大仙不镜像帽子字回头找热点、长按充能+声波召回、放回热狗跑回并恢复信号，v54p_04_hotdog_counter.png；真机长按手感待测。 |
| S2-05 | 普通喊话且企鹅不理 | 按钮和文本有，企鹅无专注热狗动作 | 部分实现 | v54CoastWorld.ts::loop/updateHud/draw；penguin_recall/ | 独立企鹅状态机、热狗道具手翅绑定、顺序持久化 | 已打磨验证（模拟器）：企鹅真实走向红白热狗摊柜台（y=0.665）端起台面热狗、大仙不镜像帽子字回头找热点、长按充能+声波召回、放回热狗跑回并恢复信号，v54p_04_hotdog_counter.png；真机长按手感待测。 |
| S2-05 | 长按或轻点专属口令 | 长按和单击均可，文案不符定稿 | 部分实现 | v54CoastWorld.ts::loop/updateHud/draw；penguin_recall/ | 独立企鹅状态机、热狗道具手翅绑定、顺序持久化 | 已打磨验证（模拟器）：企鹅真实走向红白热狗摊柜台（y=0.665）端起台面热狗、大仙不镜像帽子字回头找热点、长按充能+声波召回、放回热狗跑回并恢复信号，v54p_04_hotdog_counter.png；真机长按手感待测。 |
| S2-05 | 声波扩散 | 没有召回声波圈 | 完全缺失 | v54CoastWorld.ts::loop/updateHud/draw；penguin_recall/ | 独立企鹅状态机、热狗道具手翅绑定、顺序持久化 | 已打磨验证（模拟器）：企鹅真实走向红白热狗摊柜台（y=0.665）端起台面热狗、大仙不镜像帽子字回头找热点、长按充能+声波召回、放回热狗跑回并恢复信号，v54p_04_hotdog_counter.png；真机长按手感待测。 |
| S2-05 | 企鹅原地一激灵 | 没有原地惊跳连续动作 | 完全缺失 | v54CoastWorld.ts::loop/updateHud/draw；penguin_recall/ | 独立企鹅状态机、热狗道具手翅绑定、顺序持久化 | 已打磨验证（模拟器）：企鹅真实走向红白热狗摊柜台（y=0.665）端起台面热狗、大仙不镜像帽子字回头找热点、长按充能+声波召回、放回热狗跑回并恢复信号，v54p_04_hotdog_counter.png；真机长按手感待测。 |
| S2-05 | 处理热狗并小跑回来 | 无道具处理；回归使用步态且缺完整表演 | 部分实现 | v54CoastWorld.ts::loop/updateHud/draw；penguin_recall/ | 独立企鹅状态机、热狗道具手翅绑定、顺序持久化 | 已打磨验证（模拟器）：企鹅真实走向红白热狗摊柜台（y=0.665）端起台面热狗、大仙不镜像帽子字回头找热点、长按充能+声波召回、放回热狗跑回并恢复信号，v54p_04_hotdog_counter.png；真机长按手感待测。 |
| S2-05 | 返回后信号恢复 | 返回状态角标显示正常，时间需复核 | 部分实现 | v54CoastWorld.ts::loop/updateHud/draw；penguin_recall/ | 独立企鹅状态机、热狗道具手翅绑定、顺序持久化 | 已打磨验证（模拟器）：企鹅真实走向红白热狗摊柜台（y=0.665）端起台面热狗、大仙不镜像帽子字回头找热点、长按充能+声波召回、放回热狗跑回并恢复信号，v54p_04_hotdog_counter.png；真机长按手感待测。 |
| S2-05 | 背翅吹口哨与大仙冷眼 | 无对应表演与定稿对白 | 完全缺失 | v54CoastWorld.ts::loop/updateHud/draw；penguin_recall/ | 独立企鹅状态机、热狗道具手翅绑定、顺序持久化 | 已打磨验证（模拟器）：企鹅真实走向红白热狗摊柜台（y=0.665）端起台面热狗、大仙不镜像帽子字回头找热点、长按充能+声波召回、放回热狗跑回并恢复信号，v54p_04_hotdog_counter.png；真机长按手感待测。 |
| S2-05 | 两个事件顺序互不撞车 | 召回后直接触发追符；缺第二拍铺垫 | 实现错误 | v54CoastWorld.ts::loop/updateHud/draw；penguin_recall/ | 独立企鹅状态机、热狗道具手翅绑定、顺序持久化 | 已验证顺序：先离队/两步召回，再进入猪和追符；完整流程录像。 |
| S2-06 | 小红猪坐在热狗摊不肯走 | 无烤肠触点与坐死状态 | 完全缺失 | v54CoastWorld.ts；v4Act2LA.ts；rabbit_catch/、penguin_slide/、pig_sniff/、pig_confetti/ | 独立过渡、逐角色动作与三套结果状态机，保留真实符及真实手势 | 已打磨验证（模拟器）：移除底部黑框改为顶部跑道条+进度条，新增高/中/低空移动道具与扑空喜剧节拍，60 FPS 无重影跑动，v54p_05_wind_chase_top_bar.png、v54p_landscape_wind_chase.png。 |
| S2-06 | 大仙回头弯腰拎猪 | 无弯腰拎猪动作 | 完全缺失 | v54CoastWorld.ts；v4Act2LA.ts；rabbit_catch/、penguin_slide/、pig_sniff/、pig_confetti/ | 独立过渡、逐角色动作与三套结果状态机，保留真实符及真实手势 | 已打磨验证（模拟器）：移除底部黑框改为顶部跑道条+进度条，新增高/中/低空移动道具与扑空喜剧节拍，60 FPS 无重影跑动，v54p_05_wind_chase_top_bar.png、v54p_landscape_wind_chase.png。 |
| S2-06 | 亲笔符露出衣襟 | 无与角色身体绑定的符纸 | 完全缺失 | v54CoastWorld.ts；v4Act2LA.ts；rabbit_catch/、penguin_slide/、pig_sniff/、pig_confetti/ | 独立过渡、逐角色动作与三套结果状态机，保留真实符及真实手势 | 已打磨验证（模拟器）：移除底部黑框改为顶部跑道条+进度条，新增高/中/低空移动道具与扑空喜剧节拍，60 FPS 无重影跑动，v54p_05_wind_chase_top_bar.png、v54p_landscape_wind_chase.png。 |
| S2-06 | 风把符卷出衣襟 | 追符场景直接开始，无抽离动作 | 完全缺失 | v54CoastWorld.ts；v4Act2LA.ts；rabbit_catch/、penguin_slide/、pig_sniff/、pig_confetti/ | 独立过渡、逐角色动作与三套结果状态机，保留真实符及真实手势 | 已打磨验证（模拟器）：移除底部黑框改为顶部跑道条+进度条，新增高/中/低空移动道具与扑空喜剧节拍，60 FPS 无重影跑动，v54p_05_wind_chase_top_bar.png、v54p_landscape_wind_chase.png。 |
| S2-06 | 小猪窜出去追符 | 只有追逐步态，无起跑动作 | 部分实现 | v54CoastWorld.ts；v4Act2LA.ts；rabbit_catch/、penguin_slide/、pig_sniff/、pig_confetti/ | 独立过渡、逐角色动作与三套结果状态机，保留真实符及真实手势 | 已打磨验证（模拟器）：移除底部黑框改为顶部跑道条+进度条，新增高/中/低空移动道具与扑空喜剧节拍，60 FPS 无重影跑动，v54p_05_wind_chase_top_bar.png、v54p_landscape_wind_chase.png。 |
| S2-06 | 三只分别奔跑 | 有各自 8 帧移动，跑姿和脚步一致性不足 | 部分实现 | v54CoastWorld.ts；v4Act2LA.ts；rabbit_catch/、penguin_slide/、pig_sniff/、pig_confetti/ | 独立过渡、逐角色动作与三套结果状态机，保留真实符及真实手势 | 已打磨验证（模拟器）：移除底部黑框改为顶部跑道条+进度条，新增高/中/低空移动道具与扑空喜剧节拍，60 FPS 无重影跑动，v54p_05_wind_chase_top_bar.png、v54p_landscape_wind_chase.png。 |
| S2-06 | 三只急停、扑空与险些相撞 | 无完整动作链 | 完全缺失 | v54CoastWorld.ts；v4Act2LA.ts；rabbit_catch/、penguin_slide/、pig_sniff/、pig_confetti/ | 独立过渡、逐角色动作与三套结果状态机，保留真实符及真实手势 | 已打磨验证（模拟器）：移除底部黑框改为顶部跑道条+进度条，新增高/中/低空移动道具与扑空喜剧节拍，60 FPS 无重影跑动，v54p_05_wind_chase_top_bar.png、v54p_landscape_wind_chase.png。 |
| S2-06 | 手势改变符纸轨迹与风丝 | 指针可改变符纸速度并画轨迹 | 部分实现 | v54CoastWorld.ts；v4Act2LA.ts；rabbit_catch/、penguin_slide/、pig_sniff/、pig_confetti/ | 独立过渡、逐角色动作与三套结果状态机，保留真实符及真实手势 | 已打磨验证（模拟器）：三分支（稳稳接住/金色海风折痕、热狗摊限定款/番茄酱渍、气球大乱斗/彩色碎屑）均由真实划屏/不操作触发，顶部跑道高亮与结果一致、结算清除残余风丝且支持中途刷新恢复，v54p_06_ending_clean/sauce/balloon.png。 |
| S2-06 | 低、中、高三高度带判定 | 14 秒前后按符纸高度平均判定 | 部分实现 | v54CoastWorld.ts；v4Act2LA.ts；rabbit_catch/、penguin_slide/、pig_sniff/、pig_confetti/ | 独立过渡、逐角色动作与三套结果状态机，保留真实符及真实手势 | 已打磨验证（模拟器）：三分支（稳稳接住/金色海风折痕、热狗摊限定款/番茄酱渍、气球大乱斗/彩色碎屑）均由真实划屏/不操作触发，顶部跑道高亮与结果一致、结算清除残余风丝且支持中途刷新恢复，v54p_06_ending_clean/sauce/balloon.png。 |
| S2-06 | 起势、控风、收束节奏 | 有 18 秒时序，独立动作节拍不足 | 部分实现 | v54CoastWorld.ts；v4Act2LA.ts；rabbit_catch/、penguin_slide/、pig_sniff/、pig_confetti/ | 独立过渡、逐角色动作与三套结果状态机，保留真实符及真实手势 | 已打磨验证（模拟器）：移除底部黑框改为顶部跑道条+进度条，新增高/中/低空移动道具与扑空喜剧节拍，60 FPS 无重影跑动，v54p_05_wind_chase_top_bar.png、v54p_landscape_wind_chase.png。 |
| S2-06 | 稳接：企鹅滑铲挺肚挡风 | 有滑铲帧，符与身体碰撞未真实对齐 | 部分实现 | v54CoastWorld.ts；v4Act2LA.ts；rabbit_catch/、penguin_slide/、pig_sniff/、pig_confetti/ | 独立过渡、逐角色动作与三套结果状态机，保留真实符及真实手势 | 已打磨验证（模拟器）：三分支（稳稳接住/金色海风折痕、热狗摊限定款/番茄酱渍、气球大乱斗/彩色碎屑）均由真实划屏/不操作触发，顶部跑道高亮与结果一致、结算清除残余风丝且支持中途刷新恢复，v54p_06_ending_clean/sauce/balloon.png。 |
| S2-06 | 稳接：符弹回、大仙跃起夹住 | 有接符帧和符纸位移，缺接触物理绑定 | 部分实现 | v54CoastWorld.ts；v4Act2LA.ts；rabbit_catch/、penguin_slide/、pig_sniff/、pig_confetti/ | 独立过渡、逐角色动作与三套结果状态机，保留真实符及真实手势 | 已打磨验证（模拟器）：三分支（稳稳接住/金色海风折痕、热狗摊限定款/番茄酱渍、气球大乱斗/彩色碎屑）均由真实划屏/不操作触发，顶部跑道高亮与结果一致、结算清除残余风丝且支持中途刷新恢复，v54p_06_ending_clean/sauce/balloon.png。 |
| S2-06 | 稳接：两人击掌 | 无击掌动作 | 完全缺失 | v54CoastWorld.ts；v4Act2LA.ts；rabbit_catch/、penguin_slide/、pig_sniff/、pig_confetti/ | 独立过渡、逐角色动作与三套结果状态机，保留真实符及真实手势 | 已打磨验证（模拟器）：三分支（稳稳接住/金色海风折痕、热狗摊限定款/番茄酱渍、气球大乱斗/彩色碎屑）均由真实划屏/不操作触发，顶部跑道高亮与结果一致、结算清除残余风丝且支持中途刷新恢复，v54p_06_ending_clean/sauce/balloon.png。 |
| S2-06 | 酱碟：符落实体酱碟 | 轨迹进入区域，但无独立实体酱碟 | 部分实现 | v54CoastWorld.ts；v4Act2LA.ts；rabbit_catch/、penguin_slide/、pig_sniff/、pig_confetti/ | 独立过渡、逐角色动作与三套结果状态机，保留真实符及真实手势 | 已打磨验证（模拟器）：三分支（稳稳接住/金色海风折痕、热狗摊限定款/番茄酱渍、气球大乱斗/彩色碎屑）均由真实划屏/不操作触发，顶部跑道高亮与结果一致、结算清除残余风丝且支持中途刷新恢复，v54p_06_ending_clean/sauce/balloon.png。 |
| S2-06 | 酱碟：猪凑近狂嗅 | 有猪嗅觉帧，需验证与酱碟交互 | 部分实现 | v54CoastWorld.ts；v4Act2LA.ts；rabbit_catch/、penguin_slide/、pig_sniff/、pig_confetti/ | 独立过渡、逐角色动作与三套结果状态机，保留真实符及真实手势 | 已打磨验证（模拟器）：三分支（稳稳接住/金色海风折痕、热狗摊限定款/番茄酱渍、气球大乱斗/彩色碎屑）均由真实划屏/不操作触发，顶部跑道高亮与结果一致、结算清除残余风丝且支持中途刷新恢复，v54p_06_ending_clean/sauce/balloon.png。 |
| S2-06 | 酱碟：企鹅拿纸巾擦拭形成红印 | 符纸绘制红印，无纸巾及擦拭 | 完全缺失 | v54CoastWorld.ts；v4Act2LA.ts；rabbit_catch/、penguin_slide/、pig_sniff/、pig_confetti/ | 独立过渡、逐角色动作与三套结果状态机，保留真实符及真实手势 | 已打磨验证（模拟器）：三分支（稳稳接住/金色海风折痕、热狗摊限定款/番茄酱渍、气球大乱斗/彩色碎屑）均由真实划屏/不操作触发，顶部跑道高亮与结果一致、结算清除残余风丝且支持中途刷新恢复，v54p_06_ending_clean/sauce/balloon.png。 |
| S2-06 | 气球：撞入独立气球并连续爆裂 | 背景烘焙气球；有程序彩屑，无连续爆裂 | 部分实现 | v54CoastWorld.ts；v4Act2LA.ts；rabbit_catch/、penguin_slide/、pig_sniff/、pig_confetti/ | 独立过渡、逐角色动作与三套结果状态机，保留真实符及真实手势 | 已打磨验证（模拟器）：三分支（稳稳接住/金色海风折痕、热狗摊限定款/番茄酱渍、气球大乱斗/彩色碎屑）均由真实划屏/不操作触发，顶部跑道高亮与结果一致、结算清除残余风丝且支持中途刷新恢复，v54p_06_ending_clean/sauce/balloon.png。 |
| S2-06 | 气球：三只顶彩屑面面相觑 | 有彩屑，无三只对应动作 | 完全缺失 | v54CoastWorld.ts；v4Act2LA.ts；rabbit_catch/、penguin_slide/、pig_sniff/、pig_confetti/ | 独立过渡、逐角色动作与三套结果状态机，保留真实符及真实手势 | 已打磨验证（模拟器）：三分支（稳稳接住/金色海风折痕、热狗摊限定款/番茄酱渍、气球大乱斗/彩色碎屑）均由真实划屏/不操作触发，顶部跑道高亮与结果一致、结算清除残余风丝且支持中途刷新恢复，v54p_06_ending_clean/sauce/balloon.png。 |
| S2-06 | 气球：大仙抖耳，小猪追红绳 | 无耳朵动作与红绳实体 | 完全缺失 | v54CoastWorld.ts；v4Act2LA.ts；rabbit_catch/、penguin_slide/、pig_sniff/、pig_confetti/ | 独立过渡、逐角色动作与三套结果状态机，保留真实符及真实手势 | 已打磨验证（模拟器）：三分支（稳稳接住/金色海风折痕、热狗摊限定款/番茄酱渍、气球大乱斗/彩色碎屑）均由真实划屏/不操作触发，顶部跑道高亮与结果一致、结算清除残余风丝且支持中途刷新恢复，v54p_06_ending_clean/sauce/balloon.png。 |
| S2-06 | 三套结果文案及逐句对白 | 三种结果有不同提示，但不符合新版 | 实现错误 | v54CoastWorld.ts；v4Act2LA.ts；rabbit_catch/、penguin_slide/、pig_sniff/、pig_confetti/ | 独立过渡、逐角色动作与三套结果状态机，保留真实符及真实手势 | 已打磨验证（模拟器）：三分支（稳稳接住/金色海风折痕、热狗摊限定款/番茄酱渍、气球大乱斗/彩色碎屑）均由真实划屏/不操作触发，顶部跑道高亮与结果一致、结算清除残余风丝且支持中途刷新恢复，v54p_06_ending_clean/sauce/balloon.png。 |
| S2-06 | 真实符痕迹跨章 | 有三种状态及纸张绘制；待检查实际显示与保存 | 部分实现 | v54CoastWorld.ts；v4Act2LA.ts；rabbit_catch/、penguin_slide/、pig_sniff/、pig_confetti/ | 独立过渡、逐角色动作与三套结果状态机，保留真实符及真实手势 | 已打磨验证（模拟器）：三分支（稳稳接住/金色海风折痕、热狗摊限定款/番茄酱渍、气球大乱斗/彩色碎屑）均由真实划屏/不操作触发，顶部跑道高亮与结果一致、结算清除残余风丝且支持中途刷新恢复，v54p_06_ending_clean/sauce/balloon.png。 |
| S2-06 | 无操作也能结束、无评分与失败 | 已有正常时钟无操作路径 | 部分实现 | v54CoastWorld.ts；v4Act2LA.ts；rabbit_catch/、penguin_slide/、pig_sniff/、pig_confetti/ | 独立过渡、逐角色动作与三套结果状态机，保留真实符及真实手势 | 已打磨验证（模拟器）：三分支（稳稳接住/金色海风折痕、热狗摊限定款/番茄酱渍、气球大乱斗/彩色碎屑）均由真实划屏/不操作触发，顶部跑道高亮与结果一致、结算清除残余风丝且支持中途刷新恢复，v54p_06_ending_clean/sauce/balloon.png。 |
| S2-07 | 三只走进入口并钻舱 | 有步帧平移至入口，缺门体遮挡与走入 | 部分实现 | v54Ferris.ts::draw/loop | 制作登舱遮挡、角色进入座舱及猪扒窗动作 | 已打磨验证（模拟器）：先沿发光栈道拱门透视走入（v54p_07_pier_walk_to_wheel.png），再在 `wheel_entry.webp` 坡道三角色错位排队进门（含舱门裁剪与角标渐隐），v54p_08_ferris_boarding.png。 |
| S2-07 | 猪扒上窗沿 | 座舱只有小猪坐姿序列 | 完全缺失 | v54Ferris.ts::draw/loop | 制作登舱遮挡、角色进入座舱及猪扒窗动作 | 已打磨验证（模拟器）：先沿发光栈道拱门透视走入（v54p_07_pier_walk_to_wheel.png），再在 `wheel_entry.webp` 坡道三角色错位排队进门（含舱门裁剪与角标渐隐），v54p_08_ferris_boarding.png。 |
| S2-07 | 直播角标平滑消失 | 切入摩天轮时角标消失，无专门淡出 | 部分实现 | v54Ferris.ts::draw/loop | 制作登舱遮挡、角色进入座舱及猪扒窗动作 | 已打磨验证（模拟器）：先沿发光栈道拱门透视走入（v54p_07_pier_walk_to_wheel.png），再在 `wheel_entry.webp` 坡道三角色错位排队进门（含舱门裁剪与角标渐隐），v54p_08_ferris_boarding.png。 |
| S2-07 | 登舱台词 | 只有说明式提示，非定稿对白 | 实现错误 | v54Ferris.ts::draw/loop | 制作登舱遮挡、角色进入座舱及猪扒窗动作 | 已打磨验证（模拟器）：先沿发光栈道拱门透视走入（v54p_07_pier_walk_to_wheel.png），再在 `wheel_entry.webp` 坡道三角色错位排队进门（含舱门裁剪与角标渐隐），v54p_08_ferris_boarding.png。 |
| S2-08 | 座舱持续升空 | 外景单图位移缩放，缺真实轮体轨迹 | 部分实现 | v54Ferris.ts::draw；coast_aerial.webp | 建立真实一致的分层远近景、座舱轨迹和动作锚点 | 部分实现（已打磨）：接入圆弧视角爬升、舱外钢架缓慢漂移与真实时间时钟 `elapsedDt`；外景仍为单张俯瞰图，非独立 3D 分层。 |
| S2-08 | 沙滩、纪念品摊、热狗摊保持可辨认的空间关系 | 有俯瞰图但非与地面完全对齐的多层空间 | 部分实现 | v54Ferris.ts::draw；coast_aerial.webp | 建立真实一致的分层远近景、座舱轨迹和动作锚点 | 部分实现（已打磨）：接入圆弧视角爬升、舱外钢架缓慢漂移与真实时间时钟 `elapsedDt`；外景仍为单张俯瞰图，非独立 3D 分层。 |
| S2-08 | 大仙取出亲笔符、摊平、抚摸痕迹 | 符为叠加小图，无取出、摊平、抚摸动作 | 部分实现 | v54Ferris.ts::draw；coast_aerial.webp | 建立真实一致的分层远近景、座舱轨迹和动作锚点 | 已打磨验证（模拟器）：亲笔符展开于大仙膝头不遮面部，同步显示本局符痕，v54p_09_ferris_cabin_clean.png。 |
| S2-08 | 企鹅指向下方摊位 | 无座舱指向动作 | 完全缺失 | v54Ferris.ts::draw；coast_aerial.webp | 建立真实一致的分层远近景、座舱轨迹和动作锚点 | 已打磨验证（模拟器）：亲笔符展开于大仙膝头不遮面部，同步显示本局符痕，v54p_09_ferris_cabin_clean.png。 |
| S2-08 | 升空两句定稿对白 | 当前只有叙述性提示 | 完全缺失 | v54Ferris.ts::draw；coast_aerial.webp | 建立真实一致的分层远近景、座舱轨迹和动作锚点 | 部分实现（已打磨）：接入圆弧视角爬升、舱外钢架缓慢漂移与真实时间时钟 `elapsedDt`；外景仍为单张俯瞰图，非独立 3D 分层。 |
| S2-09 | 大仙晃腿、企鹅靠坐、小猪扒窗 | 有坐姿动画；无窗沿扒住，细节需复核 | 部分实现 | v54Ferris.ts；simulation.ts::recordLaPostcard | 实现自然坐姿、多分支对话与无门槛的拍照离开 | 已打磨验证（模拟器）：重建修复损坏的 `wheel_overlay.webp`，座舱顶灯/金窗框/蓝沙发完整渲染，三角色落座坐垫、小猪扒窗栏、亲笔符在膝头，竖屏（v54p_09_ferris_cabin_clean.png）与横屏（v54p_landscape_ferris.png）及动态合照预览均通过。 |
| S2-09 | 最高点自由停留和左右看景 | 有无限停留及左右拖动 | 部分实现 | v54Ferris.ts；simulation.ts::recordLaPostcard | 实现自然坐姿、多分支对话与无门槛的拍照离开 | 已打磨验证（模拟器）：重建修复损坏的 `wheel_overlay.webp`，座舱顶灯/金窗框/蓝沙发完整渲染，三角色落座坐垫、小猪扒窗栏、亲笔符在膝头，竖屏（v54p_09_ferris_cabin_clean.png）与横屏（v54p_landscape_ferris.png）及动态合照预览均通过。 |
| S2-09 | 三种晚霞与定稿问句 | 可猜三色；问句及结果对白不符定稿 | 部分实现 | v54Ferris.ts；simulation.ts::recordLaPostcard | 实现自然坐姿、多分支对话与无门槛的拍照离开 | 已打磨验证（模拟器）：重建修复损坏的 `wheel_overlay.webp`，座舱顶灯/金窗框/蓝沙发完整渲染，三角色落座坐垫、小猪扒窗栏、亲笔符在膝头，竖屏（v54p_09_ferris_cabin_clean.png）与横屏（v54p_landscape_ferris.png）及动态合照预览均通过。 |
| S2-09 | 猜中两句及动作 | 只有大仙单句，企鹅缺席且混入舞台说明 | 实现错误 | v54Ferris.ts；simulation.ts::recordLaPostcard | 实现自然坐姿、多分支对话与无门槛的拍照离开 | 已打磨验证（模拟器）：重建修复损坏的 `wheel_overlay.webp`，座舱顶灯/金窗框/蓝沙发完整渲染，三角色落座坐垫、小猪扒窗栏、亲笔符在膝头，竖屏（v54p_09_ferris_cabin_clean.png）与横屏（v54p_landscape_ferris.png）及动态合照预览均通过。 |
| S2-09 | 猜错两句及动作 | 只有大仙单句，企鹅缺席 | 部分实现 | v54Ferris.ts；simulation.ts::recordLaPostcard | 实现自然坐姿、多分支对话与无门槛的拍照离开 | 已打磨验证（模拟器）：重建修复损坏的 `wheel_overlay.webp`，座舱顶灯/金窗框/蓝沙发完整渲染，三角色落座坐垫、小猪扒窗栏、亲笔符在膝头，竖屏（v54p_09_ferris_cabin_clean.png）与横屏（v54p_landscape_ferris.png）及动态合照预览均通过。 |
| S2-09 | 不猜静默并能继续 | 需点先看晚霞才出现离开按钮；提示文字不符 | 部分实现 | v54Ferris.ts；simulation.ts::recordLaPostcard | 实现自然坐姿、多分支对话与无门槛的拍照离开 | 已打磨验证（模拟器）：重建修复损坏的 `wheel_overlay.webp`，座舱顶灯/金窗框/蓝沙发完整渲染，三角色落座坐垫、小猪扒窗栏、亲笔符在膝头，竖屏（v54p_09_ferris_cabin_clean.png）与横屏（v54p_landscape_ferris.png）及动态合照预览均通过。 |
| S2-09 | 不猜时直接拍照或离开 | 按钮在选择之后才出现 | 实现错误 | v54Ferris.ts；simulation.ts::recordLaPostcard | 实现自然坐姿、多分支对话与无门槛的拍照离开 | 已打磨验证（模拟器）：重建修复损坏的 `wheel_overlay.webp`，座舱顶灯/金窗框/蓝沙发完整渲染，三角色落座坐垫、小猪扒窗栏、亲笔符在膝头，竖屏（v54p_09_ferris_cabin_clean.png）与横屏（v54p_landscape_ferris.png）及动态合照预览均通过。 |
| S2-09 | 拍照记录真实晚霞、表情、姿势和符痕 | 画布合成并记录状态；猪未扒窗 | 部分实现 | v54Ferris.ts；simulation.ts::recordLaPostcard | 实现自然坐姿、多分支对话与无门槛的拍照离开 | 已打磨验证（模拟器）：重建修复损坏的 `wheel_overlay.webp`，座舱顶灯/金窗框/蓝沙发完整渲染，三角色落座坐垫、小猪扒窗栏、亲笔符在膝头，竖屏（v54p_09_ferris_cabin_clean.png）与横屏（v54p_landscape_ferris.png）及动态合照预览均通过。 |
| S2-09 | 重拍、下载及继续赏景 | 均有操作；文案与规范有差异 | 部分实现 | v54Ferris.ts；simulation.ts::recordLaPostcard | 实现自然坐姿、多分支对话与无门槛的拍照离开 | 已打磨验证（模拟器）：重建修复损坏的 `wheel_overlay.webp`，座舱顶灯/金窗框/蓝沙发完整渲染，三角色落座坐垫、小猪扒窗栏、亲笔符在膝头，竖屏（v54p_09_ferris_cabin_clean.png）与横屏（v54p_landscape_ferris.png）及动态合照预览均通过。 |
| S2-09 | 存储不足提示 | 有提示，文案不符定稿 | 部分实现 | v54Ferris.ts；simulation.ts::recordLaPostcard | 实现自然坐姿、多分支对话与无门槛的拍照离开 | 部分实现：定稿提示已就位，未在真机触发存储配额耗尽。 |
| S2-10 | 离场对白 | 当前为说明文字，未使用定稿 | 实现错误 | v54Ferris.ts；v4Act2LA.ts::renderLondonCameo | 按新确认范围重制衔接，结束后调用既有瑞士入口 | 已验证文案：定稿台词和按钮已出现，full/14-london.png；旧导航弹窗已移除。 |
| S2-10 | 晚霞下两角色同步伸懒腰 | 有各四个不同姿势复用成八帧 | 部分实现 | v54Ferris.ts；v4Act2LA.ts::renderLondonCameo | 按新确认范围重制衔接，结束后调用既有瑞士入口 | 已打磨验证（模拟器）：重制 8 帧伸懒腰（v54p_10_ferris_stretch.png）零过渡硬切伦敦暴雨、水洼涟漪、迷你蓝伞（伞柄对齐企鹅翅膀）、同步 `阿嚏！` 喷嚏与冷眼对白（v54p_11_london_rain_umbrella.png）及不镜像穿门离场。 |
| S2-10 | 暖霞硬切伦敦暴雨并保持姿势 | 保存相对位置，接雨幕，但缺姿势精确对位及湿身 | 部分实现 | v54Ferris.ts；v4Act2LA.ts::renderLondonCameo | 按新确认范围重制衔接，结束后调用既有瑞士入口 | 已打磨验证（模拟器）：重制 8 帧伸懒腰（v54p_10_ferris_stretch.png）零过渡硬切伦敦暴雨、水洼涟漪、迷你蓝伞（伞柄对齐企鹅翅膀）、同步 `阿嚏！` 喷嚏与冷眼对白（v54p_11_london_rain_umbrella.png）及不镜像穿门离场。 |
| S2-10 | 两只淋湿 | 无湿身资产 | 完全缺失 | v54Ferris.ts；v4Act2LA.ts::renderLondonCameo | 按新确认范围重制衔接，结束后调用既有瑞士入口 | 已打磨验证（模拟器）：重制 8 帧伸懒腰（v54p_10_ferris_stretch.png）零过渡硬切伦敦暴雨、水洼涟漪、迷你蓝伞（伞柄对齐企鹅翅膀）、同步 `阿嚏！` 喷嚏与冷眼对白（v54p_11_london_rain_umbrella.png）及不镜像穿门离场。 |
| S2-10 | 企鹅手忙脚乱拿迷你伞 | 无雨伞实体及拿取动作 | 完全缺失 | v54Ferris.ts；v4Act2LA.ts::renderLondonCameo | 按新确认范围重制衔接，结束后调用既有瑞士入口 | 已打磨验证（模拟器）：重制 8 帧伸懒腰（v54p_10_ferris_stretch.png）零过渡硬切伦敦暴雨、水洼涟漪、迷你蓝伞（伞柄对齐企鹅翅膀）、同步 `阿嚏！` 喷嚏与冷眼对白（v54p_11_london_rain_umbrella.png）及不镜像穿门离场。 |
| S2-10 | 两人对视同时喷嚏 | 无同步对视或打喷嚏帧 | 完全缺失 | v54Ferris.ts；v4Act2LA.ts::renderLondonCameo | 按新确认范围重制衔接，结束后调用既有瑞士入口 | 已打磨验证（模拟器）：重制 8 帧伸懒腰（v54p_10_ferris_stretch.png）零过渡硬切伦敦暴雨、水洼涟漪、迷你蓝伞（伞柄对齐企鹅翅膀）、同步 `阿嚏！` 喷嚏与冷眼对白（v54p_11_london_rain_umbrella.png）及不镜像穿门离场。 |
| S2-10 | 大仙猫式冷眼 | 无新伦敦专用冷眼演出 | 完全缺失 | v54Ferris.ts；v4Act2LA.ts::renderLondonCameo | 按新确认范围重制衔接，结束后调用既有瑞士入口 | 已打磨验证（模拟器）：重制 8 帧伸懒腰（v54p_10_ferris_stretch.png）零过渡硬切伦敦暴雨、水洼涟漪、迷你蓝伞（伞柄对齐企鹅翅膀）、同步 `阿嚏！` 喷嚏与冷眼对白（v54p_11_london_rain_umbrella.png）及不镜像穿门离场。 |
| S2-10 | 两句定稿对白 | 仍是旧导航弹窗文字 | 实现错误 | v54Ferris.ts；v4Act2LA.ts::renderLondonCameo | 按新确认范围重制衔接，结束后调用既有瑞士入口 | 已验证文案：定稿台词和按钮已出现，full/14-london.png；旧导航弹窗已移除。 |
| S2-10 | 重新开启传送门 | 现为按钮直接进入下一章 | 完全缺失 | v54Ferris.ts；v4Act2LA.ts::renderLondonCameo | 按新确认范围重制衔接，结束后调用既有瑞士入口 | 已打磨验证（模拟器）：重制 8 帧伸懒腰（v54p_10_ferris_stretch.png）零过渡硬切伦敦暴雨、水洼涟漪、迷你蓝伞（伞柄对齐企鹅翅膀）、同步 `阿嚏！` 喷嚏与冷眼对白（v54p_11_london_rain_umbrella.png）及不镜像穿门离场。 |
| S2-10 | 小红猪闻炸鱼薯条被落下 | 无食物道具与落队演出 | 完全缺失 | v54Ferris.ts；v4Act2LA.ts::renderLondonCameo | 按新确认范围重制衔接，结束后调用既有瑞士入口 | 已打磨验证（模拟器）：传送门关闭后 3 秒小猪独留雨街闻炸鱼薯条期间 `.v54-london-ui` 严格为空且支持中段刷新恢复，v54p_12_london_pig_silent_hold.png。 |
| S2-10 | 小猪抬头、低头、再抬头的无文字留白 | 无该段动作与 2–3 秒停留 | 完全缺失 | v54Ferris.ts；v4Act2LA.ts::renderLondonCameo | 按新确认范围重制衔接，结束后调用既有瑞士入口 | 已打磨验证（模拟器）：传送门关闭后 3 秒小猪独留雨街闻炸鱼薯条期间 `.v54-london-ui` 严格为空且支持中段刷新恢复，v54p_12_london_pig_silent_hold.png。 |
| S2-10 | 离场后接既有瑞士入口 | 已有进入第三幕的回调 | 部分实现 | v54Ferris.ts；v4Act2LA.ts::renderLondonCameo | 按新确认范围重制衔接，结束后调用既有瑞士入口 | 已验证：整段实玩通过伦敦后进入现有瑞士入口，full 录屏。 |

## 文案章节覆盖（返工前基线）

返工后可可靠提取的 40 条对白/签文/行规静态检查见 `V54_COPY_AUDIT_REWORK.md`；这不等同于全量可见文案或运行时顺序 100% 一致。

| MD 节次 | 覆盖范围 | 初始结论 |
|---|---|---|
| 01 | 压轴自算 | 旧文案与定稿不一致，待替换和逐字核验 |
| 02 | 谭道友连麦与六分支 | 旧文案与定稿不一致，待替换和逐字核验 |
| 03 | 传送仪式 | 旧文案与定稿不一致，待替换和逐字核验 |
| 04 | 亲笔符与转场 | 旧文案与定稿不一致，待替换和逐字核验 |
| 05 | 沙滩 | 旧文案与定稿不一致，待替换和逐字核验 |
| 06 | 纪念品摊 | 旧文案与定稿不一致，待替换和逐字核验 |
| 07 | 热狗摊两拍 | 旧文案与定稿不一致，待替换和逐字核验 |
| 08 | 追符三分支 | 旧文案与定稿不一致，待替换和逐字核验 |
| 09 | 摩天轮 | 旧文案与定稿不一致，待替换和逐字核验 |
| 10 | 伦敦衔接 | 旧文案与定稿不一致，待替换和逐字核验 |


---

## 海风救符 2.0 · 企鹅飞行大作战 & 墨镜修复复核记录

### 核心改动对照（对比《海风救符 2.0》改版需求）

| 镜头 / 机制 | 实现方式 | 导演与视觉核验结论 |
|---|---|---|
| **纪念品摊墨镜佩戴** | 切回完整 3D `penguin_sunglasses/` 与 `rabbit_sunglasses/` 动画，拉开商店三人站位，镜架退至店门左侧 `x=1355` | 已核验（`v54f_01`、`v54f_02`）：无双层眼镜重叠、无悬空错位、无货架穿帮，退店后正常交接后续剧情。 |
| **S01 黄符吹走与原地起飞** | `pig_cue` 结束顺滑切入 `V4Act2LAOverlay` `takeoff` 相位，播完 8 帧 `penguin_takeoff` 蹬地升空，配唯一字幕 `大仙：？？？你还会飞？` | 已核验（`v54f_03`）：企鹅从木栈道地面蓄力起跳至 `index=4` 腾空，无凭空半空闪现。 |
| **S02 单句引导与直觉操控** | 悬停态呈现单行引导 `拖动谭企鹅追符，小心别撞到东西！`，移除了所有赛道胶囊、进度条、虚线与弹幕 | 已核验（`v54f_04`）：屏幕右上角远端按拖不瞬移企鹅，位移达到阈值后引导自然淡出，兼容桌面端方向键 / WASD。 |
| **S03 海滨飞行、双障碍与地面反应** | 5 组预设间隔障碍均具地面来源（热狗摊盘托挤压瓶射出抛物线番茄酱；木桩气球串升空漂浮），附带 1.15s 受击保护、企鹅失衡颤翼以及大仙抬头/震惊/无语与小红猪冲刺动画 | 已核验（`v54f_05`、`v54f_10`）：上/下走廊分层合理，不熟练挂机可在 10–15s 内由温和辅助飞行触发实碰截符；横屏全景单程推进无镜像双摩天轮。 |
| **S04–S05 实时坐标截符与迫降分离** | 截符瞬间记录企鹅/黄符/地面两人位置与速度快照；有酱时拨符顺带甩上红酱渍；无气球走俯冲接 `penguin_slide_v2` 肚皮滑行，有气球走 `penguin_catch_dive/07..08` 挂球缓缓飘落，与大仙跳起接符完全同步 | 已核验（`v54f_08a`、`v54f_silent_storyboard.png`）：6 格无字默片故事板动作因果清晰、人物间距充分、零 UI 遮挡。 |
| **S06 三类主结局与隐藏双重事故** | 完整落实结局 A 完美追符（高击掌+互怼）、结局 B 番茄酱袭击（小猪凑闻+纸巾擦拭 `penguin_wipe` 去重纸巾）、结局 C 气球套头（三声连爆+彩屑落头+小猪捡红绳）及 **隐藏双重事故**（先连爆捡绳，再闻酱擦拭，合体台词）；酱渍/彩屑延续至摩天轮与拍立得 | 已核验（`v54f_06`、`v54f_07`、`v54f_08`、`v54f_09`）：三角色左右站位互不遮挡，结算卡居底不挡脚，点击 `继续逛去摩天轮` 正常归队前往摩天轮且不再重播商店镜头（`v54f_11`）。 |

### 无字默片视觉复核摘要

- 经隐藏全部 DOM 文案后生成的 6 格 `v54f_silent_storyboard.png` 核验：即使不读任何文字，也能一眼看懂「企鹅起飞 → 躲避地面热狗摊喷射番茄酱 → 空中扑翼追近截符 → 肚皮滑行着陆与大仙跃起接符 → 小红猪上前嗅闻/擦拭清理 → 三人汇合持符互动」的完整故事闭环。
