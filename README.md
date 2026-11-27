<div align="center">

<img src="assets/icon.png" width="96" alt="Glowbar icon">

# Glowbar

**Your Claude usage limits, glowing above the prompt.**

Two thin bars along the top of the Claude Code composer show your 5-hour and weekly usage.
Hover for exact numbers and reset times. A pixel mascot keeps you company.

[Website & live demo](https://lucasyanzy.github.io/glowbar/) · [中文说明](README.zh-CN.md) · [Install](#install)

![MIT](https://img.shields.io/badge/license-MIT-d97757) ![Claude Code 2.1.331+](https://img.shields.io/badge/Claude%20Code-2.1.331%2B-d97757) ![No network](https://img.shields.io/badge/network-none-5fbf7f)

<img src="assets/og.png" width="760" alt="Glowbar: two usage bars above the Claude Code composer, with a usage card">

</div>

## Features

- **Two bars, zero clutter.** The 5-hour window sits on the composer's edge and the weekly window just above it. No extra row, nothing covering the conversation. The ends taper softly into the composer's rounded corners.
- **Your colors.** Orange by default. **Auto** paints with Claude Code's own theme colors, so it follows light, dark and custom themes; Blue and Mono are there too.
- **Warns before you hit the wall.** A bar brightens as its window fills, within its own color, and past 85% it thickens.
- **Hover, click, pin.** Hover the bars for a card with percent used and reset times. Click the bars to pin the card while you plan your next prompt; the card's ⚙ opens settings.
- **Readable resets.** Under a day: "resets in 29 min". Beyond: "resets Thu 12/3 23:00", in your local time. English or Chinese, following your system.
- **A mascot with a life of its own.** Pick a crab (the default), a firefly or a robot. While idle it does something different every time: blinks, looks around, waves, hops, wanders sideways, dances. It snaps, flutters or scans while Claude works, cheers when a reply lands, sweats near your limit and dozes off after five quiet minutes. The firefly's tail and the robot's antenna light show your 5-hour status. Motion pauses when your system asks for reduced motion and while the window isn't focused.
- **Play with it.** Its eyes follow your pointer. Click to poke it (it hops, spins, blushes or sends hearts); rub back and forth to pet it. **Double-click for settings.**
- **See it all in 16 seconds.** Run `/glowbar demo` to watch usage climb, colors brighten and every mood play out, without waiting for real usage.

## Install

Requires the **Claude desktop app** with Claude Code **2.1.331 or newer**. The bars live in the Code tab's local sessions.

```bash
claude plugin marketplace add LucasYanzy/glowbar
```

```bash
claude plugin install glowbar@glowbar
```

Then open a new Code session. The bars appear once Claude reports your limits, usually after the first reply.

Update with `claude plugin update glowbar@glowbar`; uninstall with `claude plugin uninstall glowbar@glowbar`.

## Settings

Double-click the mascot, click the ⚙ on the usage card, or run `/glowbar`. Changes apply at once and are kept across sessions.

| Setting | Choices |
| --- | --- |
| Mascot | Crab (default) · Firefly · Robot · Hide |
| Size | Small · Medium · Large |
| Motion | On · Off |
| Colors | Orange (default) · Auto (follows your Claude theme) · Blue · Mono |
| Bars | Thin · Medium · Thick |
| Ends | How far the bars stop short of the composer's corners |
| Language | System · 中文 · English |

## Codex

On Codex, Glowbar is blue and its mascot is the robot. It installs as a Codex plugin with a usage panel showing 5-hour and weekly rings; the panel follows light and dark mode.

```bash
git clone https://github.com/LucasYanzy/glowbar.git && codex plugin marketplace add "$PWD/glowbar"
```

Then install **Glowbar** from Codex's Plugins and say "open Glowbar" in a chat.

Codex's plugin interface has no way yet to draw inside its composer. If you use [Codex Script Loader](https://github.com/JHees/codex-script-loader), the [experimental script](experimental/codex-script-loader/) draws blue bars and a robot along the Codex composer and follows Codex's own theme setting.

## Privacy

- **No network.** Glowbar makes no requests. Claude limits come from your own Claude Code session; Codex limits come from the local Codex app server.
- **No account, no keys.**
- **A tiny local cache** in `~/Library/Application Support/Glowbar` so a new session shows numbers right away.

## How it works

Claude Code reports your rate limits to each session. Glowbar is a Claude Code plugin that reads them through the plugin API (`session.measure`) and draws in the space beside the composer (`BesidePrompt`). The mascots are small pixel sprites drawn with the same API. A bundled MCP server answers "show my usage" with the same numbers, which is handy in the terminal.

## Development

```bash
./build-plugin.sh                             # builds dist/Glowbar.mcpb, the Claude Desktop usage card
node --test plugin-tests/*.cjs                # MCP server test
claude plugin validate plugin
CLAUDE_CODE_ENABLE_FUNCTION_HOOKS=1 claude plugin test plugin
python3 scripts/make-art.py                   # redraws the icon and preview image
python3 -m http.server -d docs 4173           # the website, at http://localhost:4173
```

## License

MIT. Glowbar is an independent project and is not affiliated with Anthropic or OpenAI.
