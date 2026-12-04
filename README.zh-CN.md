<div align="center">

<img src="assets/icon.png" width="96" alt="Glowbar 图标">

# Glowbar

**Claude 额度，亮在输入框上方。**

两条细线贴在 Claude Code 输入框上沿，显示 5 小时和每周用量。
悬停查看精确数字和重置时间，还有一只像素吉祥物陪着你。

[官网和在线演示](https://lucasyanzy.github.io/glowbar/) · [English](README.md) · [安装](#安装)

![MIT](https://img.shields.io/badge/license-MIT-d97757) ![Claude Code 2.1.331+](https://img.shields.io/badge/Claude%20Code-2.1.331%2B-d97757) ![不联网](https://img.shields.io/badge/network-none-5fbf7f)

<img src="assets/og.png" width="760" alt="Glowbar：Claude Code 输入框上方的两条用量条和用量卡片">

</div>

## 功能

- **两条细线，零干扰。** 5 小时周期贴着输入框上沿，每周周期在它上方。不占额外的一行，不遮挡对话，两端柔和收细，融入输入框的圆角。
- **配色随你选。** 默认橙色。选**自动**会直接使用 Claude Code 的主题色，跟随浅色、深色和自定义主题；另有蓝色和单色。
- **吉祥物就是你的 5 小时额度。** 不用看数字，瞄一眼就知道还剩多少：用得少时活蹦乱跳；过 60% 开始犯困，耷拉着眼皮、动作变慢；过 85% 冒汗、来回踱步；用完了（或本周额度用完）就趴下，头顶亮一个空电池；额度重置时满血欢呼。
- **提前看见撞墙。** 节奏预测会学习每个周期的用量增长速度：卡片上显示"照这个速度约 14:20 用完，比重置早 40 分"（或者撑得到重置）；用量条上的虚影显示到重置时会用到哪里；预计 1 小时内用完 5 小时额度时弹一次提醒。用得越多用量条越亮，超过 85% 还会加粗。
- **悬停看用量，点吉祥物改设置。** 鼠标放在用量条上弹出卡片，显示已用百分比和重置时间，点一下用量条卡片就留着。点一下吉祥物直接打开设置；点 ✕ 或再点一下关掉。
- **好读的重置时间。** 一天内显示"29 分钟后重置"，更久显示"12/3 周四 23:00 重置"，按本地时间。中英文跟随系统。
- **Minecraft 风格：挖矿。** 在"风格"里选 **Minecraft**，5 小时用量条就变成一排方块，每块是窗口的一份：剩下的方块就是剩下的额度。角色从右往左挖，站在自己挖出的矿道里对着矿面。Claude 干活时它挥镐，正在挖的那块随这一份额度用掉，按游戏里的 10 级裂纹碎开；挖掉的方块碎成小块、掉出物品，物品弹起来再飞到角色手里。照这个速度重置前会被挖到的方块颜色暗一点。挖什么看角色：史蒂夫挖石头，能挖出煤、铁、金、红石、青金石和钻石；僵尸挖圆石，蜘蛛挖苔石，末影人挖末地石（Claude 干活时还会把方块搬走，跟游戏里一样），狼挖雪地草方块，铁傀儡挖铁矿，苦力怕和猪挖草方块。额度对应游戏规则：用到 60% 角色饿了（饥饿值低不能疾跑，所以不再蹦跳），会停下来吃东西：史蒂夫啃面包，猪啃胡萝卜，狼吃猪排；85% 它时不时闪红掉血（饥饿伤害），苦力怕引信嘶嘶发白，铁傀儡出现裂痕，天也黑了：一只苦力怕从剩下的方块上摸过来找角色（角色是苦力怕时来的是僵尸）。点它就把它击退，打三下它就没了，掉下火药或腐肉，角色欢呼。到 100% 还在的苦力怕会炸，角色上床睡到重置。重置就是天亮：方块从左到右长回来，经验球飞来，没走的僵尸在阳光下烧掉。每周用量是下面的 10 颗心，按半颗算；照这个速度到周重置会掉的心描白边，只剩两颗心时会抖，跟游戏里一样。悬停任意方块或心，有游戏里那样的描边和紫边提示框。角色照游戏模型画（8×8 的脸、真实比例）：史蒂夫、苦力怕、僵尸、末影人、蜘蛛、猪、狼（尾巴越来越低，就像驯服的狼用尾巴显示血量）、铁傀儡。*非 Minecraft 官方产品，未经 Mojang 或 Microsoft 认可，与其无关。*
- **有自己小脾气的吉祥物。** 可选螃蟹（默认）、萤火虫或机器人；设置第一行的**风格**一键换好吉祥物和配色（Claude 螃蟹配橙、Codex 机器人配蓝、萤火虫配单色）。闲着时每次都不一样：眨眼、东张西望、挥手、蹦一下、横着溜达、跳舞。Claude 工作时夹钳子、扇翅膀或转眼睛；回复完成时欢呼；安静五分钟就打瞌睡。萤火虫的尾巴和机器人的天线灯也会随 5 小时额度变色。系统开启"减少动态效果"或窗口不在前台时，动画会暂停。
- **可以跟它玩。** 眼睛跟着鼠标转；每次点击也会戳它一下（它会蹦、转身、害羞或冒爱心）；来回划几下是摸摸。
- **16 秒看完全部效果。** 输入 `/glowbar demo`，看完整个 5 小时周期：用量上涨、颜色变亮、吉祥物从活蹦乱跳到用完趴下，再到重置欢呼。

## 安装

需要 **Claude 桌面版**，内置 Claude Code **2.1.331 或更新**。用量条显示在 Code 标签页的本地会话里。

```bash
claude plugin marketplace add LucasYanzy/glowbar
```

```bash
claude plugin install glowbar@glowbar
```

然后开一个新的 Code 会话。Claude 报告额度后（通常是第一条回复之后），用量条就会出现。

更新：`claude plugin update glowbar@glowbar`；卸载：`claude plugin uninstall glowbar@glowbar`。

## 教程

第一次用？四步说完——装好或更新后第一次打开 Code 会话时，Glowbar 也会自己弹一条提示说一遍。

1. **用量条。** 两条细线贴在输入框上沿：下面是 5 小时周期，上面是每周周期。悬停任意一条看精确用量和重置时间；点一下用量条能让卡片一直开着，不会因为移开鼠标就淡出。
2. **看吉祥物。** 它的精神头就是你的 5 小时额度：活蹦乱跳（不到 60%）→ 犯困（60% 以上）→ 冒汗踱步（85% 以上）→ 趴下、空电池（用完）→ 重置时欢呼。
3. **设置。** 点一下吉祥物。设置就在输入框旁边打开，全部在一页，点哪个立即生效。第一行**风格**一键设好吉祥物和配色（Claude、Codex、萤火、Minecraft），也能在"吉祥物"和"配色"里单独选。选 Minecraft 后用量条变成挖矿和 10 颗心，还会多出一行"角色"。
4. **一次看全部效果。** 输入 `/glowbar demo`，16 秒看完整个周期。随时输入 `/glowbar tutorial` 用文字再看一遍这份教程。

## 设置

点一下吉祥物就行：设置卡片在输入框旁边打开，正常宽度的窗口里所有设置都在一页，点哪个立即生效。**‹ 用量** 看用量，**✕** 或再点一下吉祥物关闭。用量卡片上的 **⚙ 设置**、输入 `/glowbar`、右键选 **Glowbar 设置**，打开的都是这同一张卡片。窗口较窄时设置分两页（**1/2 ›**）；窗口太小放不下卡片时，`/glowbar` 改在侧边面板打开。改动立即生效，并会保存下来。

| 设置 | 选项 |
| --- | --- |
| 风格 | Claude（默认，螃蟹配橙）· Codex（机器人配蓝）· 萤火（萤火虫配单色）· Minecraft（史蒂夫，挖矿）—— 一键设好吉祥物和配色 |
| 角色 | Minecraft 风格下：史蒂夫 · 苦力怕 · 僵尸 · 末影人 · 蜘蛛 · 猪 · 狼 · 铁傀儡 |
| 吉祥物 | 螃蟹（默认）· 萤火虫 · 机器人 · 隐藏 |
| 大小 | 小 · 中 · 大 |
| 动作 | 开 · 关 |
| 配色 | 橙（默认）· 自动（跟随 Claude 主题）· 蓝 · 单色 · Minecraft（挖矿方块和心） |
| 用量条 | 细 · 中 · 粗（Minecraft 风格下是草方块的大小） |
| 两端留白 | 用量条两端离输入框圆角的距离 |
| 预测提醒 | 开 · 关：预计 1 小时内用完 5 小时额度时提醒一次 |
| 语言 | 跟随系统 · 中文 · English |

## Codex

在 Codex 上，Glowbar 是蓝色的，吉祥物是机器人。请先用 ChatGPT 账号登录 Codex。

### A · 用量面板（推荐）

1. 把 Glowbar 克隆到一个固定的位置：
   ```bash
   git clone https://github.com/LucasYanzy/glowbar.git
   ```
2. 在克隆所在的文件夹里，把它登记为本地插件市场：
   ```bash
   codex plugin marketplace add "$PWD/glowbar"
   ```
3. 打开 Codex → **Plugins**，找到 **Glowbar** 并安装。没看到就重启一下 Codex。
4. 在新的本地对话里说 **"打开 Glowbar"**，会弹出显示 5 小时和每周用量的双环面板，带重置时间，并跟随系统的浅色/深色模式。

### B · 输入框用量条（实验）

Codex 的插件接口暂时不能在输入框里绘制，所以这条路要用到 [Codex Script Loader](https://github.com/JHees/codex-script-loader)。

1. 按 Codex Script Loader 自己的说明安装它。
2. **macOS：** Loader 0.6.4 只认 `Codex.app`，而新版桌面端叫 `ChatGPT.app`。在 Loader 源码目录里打上补丁：
   ```bash
   git apply /path/to/glowbar/experimental/codex-script-loader/macos-chatgpt.patch
   ```
3. 从[最新版本](https://github.com/LucasYanzy/glowbar/releases/latest)下载 **Glowbar-Codex-Composer.zip**。Windows：在 Codex 设置的 Script-Loader 页面安装这个 ZIP。macOS：解压后用 Loader 的 `install` 命令安装这个文件夹。
4. 先 ⌘Q 退出 ChatGPT，再通过 Loader 启动。输入框上会出现蓝色用量条和机器人，并跟随 Codex 自己的浅色/深色设置；选项在 设置 → Glowbar。

## 隐私

- **不联网。** Glowbar 不发出任何请求。Claude 额度来自你自己的 Claude Code 会话；Codex 额度来自本机的 Codex App Server。
- **无需账号，不用密钥。**
- **一个很小的本地缓存**，在 `~/Library/Application Support/Glowbar`，让新会话一打开就能显示数字。

## 工作原理

Claude Code 会把额度报告给每个会话。Glowbar 是一个 Claude Code 插件，通过插件接口（`session.measure`）读取额度，并在输入框旁边的区域（`BesidePrompt`）绘制。吉祥物是用同一套接口绘制的像素小精灵。插件还自带一个 MCP 服务，可以用"显示我的用量"查询同样的数字，在终端里也能用；它提供的用量面板（`server/dashboard.html`）能在任何支持渲染工具 UI 资源的 MCP 客户端里打开，不只是 Claude 桌面版和 Codex。

## 开发

```bash
./build-plugin.sh                             # 生成 dist/Glowbar.mcpb（Claude 桌面版用量卡片）
node --test plugin-tests/*.cjs                # MCP 服务测试
claude plugin validate plugin
CLAUDE_CODE_ENABLE_FUNCTION_HOOKS=1 claude plugin test plugin
python3 scripts/make-art.py                   # 重新绘制图标和预览图
python3 -m http.server -d docs 4173           # 官网，打开 http://localhost:4173
scripts/bump-version.sh --check               # 检查所有清单的版本号是否一致
scripts/bump-version.sh 2.17.0                # 一次性把所有清单的版本号改成同一个
```

想给 Glowbar 加一个新平台？看 [`docs/porting-to-a-new-harness.md`](docs/porting-to-a-new-harness.md)（英文）——简单说：只有这个平台本身就有办法读到用量信号，加上去才有意义；而且每个平台的清单都应该指向同一份 `server/` 和 `plugin/skills/glowbar/SKILL.md`，不要各自复制一份。

## 作者的另一个项目

[**Afterimage**](https://github.com/LucasYanzy/afterimage)：看清 Claude Code 和 Codex 的压缩丢掉了什么，能搜到，还能把原文找回来。

## 许可

MIT。Glowbar 是独立项目，与 Anthropic、OpenAI 无关联。
