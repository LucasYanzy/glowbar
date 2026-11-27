# XC Usage

XC Usage 可安装在 Claude 和 Codex。每个 App 显示自己的订阅额度。

## Claude Desktop

**Code 标签页的本地会话**沿输入框上沿显示两条橙色细线，贴边的一条显示 5h，上方较柔和的一条显示 1w。悬停双线或小螃蟹可查看已用、剩余、重置倒计时和本地重置时刻。如果窗口较矮，可悬停输入框下方的原生额度按钮。周期到期后，细线显示灰色轨道并等待同步新额度。细线由 Claude Code 2.1.331 起提供的悬浮区绘制，无需额外占用一行。[Claude Code Mods 扩展文档](https://code.claude.com/docs/en/plugins/mods/reference#render-sites)

小螃蟹会对输入、发送、完成和悬停作出反应。运行 `/plugin configure xc-usage@xc-usage-local` 可调节小螃蟹大小、开关动作，以及微调用量线的垂直位置和两端留白。Claude 的悬浮区会裁掉输入框内部，两条橙线沿上沿直线段绘制。

在项目目录注册本地市场，然后安装或更新插件。重新打开本地 Code 会话即可加载用量条。

```sh
claude plugin marketplace add "$PWD"
claude plugin install xc-usage@xc-usage-local
# 已安装过 XC Usage 时
claude plugin update xc-usage@xc-usage-local
```

如果 2.1.331 或更新版本的本地会话已打开，在会话里运行 `/reload-plugins`。旧会话如果仍使用 2.1.330 或更早的运行环境，请重新打开本地 Code 会话。Claude 的额度从会话自动同步，并写入本机缓存，供 Claude 的用量查询读取。Claude Desktop 的对话查询卡片可通过 [XC Usage.mcpb](./dist/XC%20Usage.mcpb) 安装。

## Codex

在本目录把项目注册为本地插件市场，随后可在 Codex 桌面端的 Plugins 里选择 **XC Usage** 并安装。

```sh
codex plugin marketplace add "$PWD"
```

也可在终端执行 `codex plugin add xc-usage@xc-usage-local`。打开新的本地 Codex 对话，输入「打开 XC Usage」可查看 Codex 的用量双环。悬停查看已用百分比和本地重置时间。Codex 桌面端的公开插件接口尚未提供输入区原生用量控件的扩展点。

### Codex Script Loader 版

[XC Usage Composer.zip](./dist/XC%20Usage%20Composer.zip) 是安装到 Codex Script Loader 的渲染脚本。蓝色 5h 和 1w 双线沿输入框上沿和两端圆角排列。鼠标在上沿停留约四分之一秒，或用 Tab 聚焦，就会显示两个周期的已用、剩余、重置倒计时和本地重置时刻。点击小机器人也可查看详情。60% 时提亮，85% 时加粗，等待新额度时显示灰色轨道。脚本通过桌面端现有的 App Server 通道调用 `account/rateLimits/read`，并在停用时移除双线。

从 Loader 启动后，在 Codex 的「设置 → XC Usage」中选择小机器人的大小和动作，也可以切换直线与圆角。改动会保存并即时显示。

Windows 上可在 Codex 设置中的 Script-Loader 页面安装 ZIP。macOS 上用 Loader 的 `install` 命令安装解压后的目录。Loader 0.6.4 的 macOS 实现只查找 `Codex.app`，而新版桌面端的安装名是 `ChatGPT.app`。从 Loader 源码根目录应用 [macOS 应用识别补丁](./codex-composer/macos-chatgpt.patch) 后，它可以识别当前桌面端。

本机的试用环境在 `.build/codex-script-loader`，已启用 XC Usage Composer。在 Finder 中双击 [打开带用量条的 Codex.command](./打开带用量条的%20Codex.command) 即可启动。已打开 ChatGPT 时，须先用 ⌘Q 退出。Loader 会为这次运行开启本机调试端口，使用期间保留启动的终端窗口。

已用当前 Mac 桌面端的输入框结构验证双线挂载到首页和对话页的边框，悬停可查看两组示例额度。实际 Mac 桌面绘制仍待验证。[Codex Script Loader](https://github.com/JHees/codex-script-loader) · [参考实现 Better UI](https://github.com/JHees/better-ui-improvements-for-codex)

## 额度与打包

Codex 通过本机的 Codex App Server 读取订阅额度，需要用 ChatGPT 账号登录。Claude 两条细线随会话报告更新，并独立处理额度缺失或过期。查询卡片里，窗口缺失和过期分别显示为「—」和「待更新」。

```sh
./build-plugin.sh
node --test plugin-tests/mcp.test.cjs
claude plugin validate plugin
claude plugin test plugin
```

数据来源见 [Claude Code Mods](https://code.claude.com/docs/en/plugins/mods/reference#mods-api-methods) 和 [Codex App Server](https://learn.chatgpt.com/docs/app-server)。
