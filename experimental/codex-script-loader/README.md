# Codex Script Loader 版（实验）

这里是给 Codex 桌面端用的渲染脚本，靠第三方的 [Codex Script Loader](https://github.com/JHees/codex-script-loader) 注入，不在 Glowbar 的正式安装路径里。

- 需要先装 Loader；Loader 0.6.4 在 macOS 上只认 `Codex.app`，新版桌面端叫 `ChatGPT.app`，要先打 [macos-chatgpt.patch](./macos-chatgpt.patch)
- 打包：`cd experimental/codex-script-loader && zip -X -q ../../dist/"Glowbar Composer.zip" manifest.json index.js`
- 本机试用：双击 `open-codex-with-glowbar.command`（需先 ⌘Q 退出 ChatGPT）

Codex 的公开插件接口出现输入区扩展点之前，这个版本保持实验状态。
