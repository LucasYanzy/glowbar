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
- **The mascot is your 5-hour window.** No number to read: a glance tells you how much is left. Lively while there's plenty; drowsy past 60%, with heavy lids and slower moves; sweating and pacing past 85%; flat out under an empty battery at 100% (or when the week is used up); cheering when the window resets.
- **Sees the wall coming.** A pace forecast learns how fast each window is filling: the card says "runs out ~14:20 at this pace, 40m early" (or that you're fine until reset), a ghost on the bar shows where you'll be at reset, and one toast warns when the 5-hour window will run out within the hour. Bars also brighten as a window fills and thicken past 85%.
- **Hover for usage, click the mascot for settings.** Hover the bars for a card with percent used and reset times; click the bars to keep it open. One click on the mascot opens settings right away; ✕ or another click closes them.
- **Readable resets.** Under a day: "resets in 29 min". Beyond: "resets Thu 12/3 23:00", in your local time. English or Chinese, following your system.
- **A mascot with a life of its own.** Pick a crab (the default), a firefly or a robot; **Style**, the first settings row, sets a mascot and colors in one tap (Claude: crab and orange, Codex: robot and blue, Firefly: firefly and mono). While idle it does something different every time: blinks, looks around, waves, hops, wanders sideways, dances. It snaps, flutters or scans while Claude works, cheers when a reply lands and dozes off after five quiet minutes. The firefly's tail and the robot's antenna also change color with your 5-hour window. Motion pauses when your system asks for reduced motion and while the window isn't focused.
- **Play with it.** Its eyes follow your pointer. Each click also pokes it (it hops, spins, blushes or sends hearts); rub back and forth to pet it.
- **A Minecraft style: a mine.** Pick **Minecraft** under Style and the 5-hour bar becomes a row of blocks, each a share of the window: the blocks left are the quota left. Your character mines in from the right and stands in its tunnel against the face. While Claude works it swings, the block it's on cracks through the game's ten break stages as that share runs down, and each broken block bursts and drops its item, which pops out and flies over to be picked up. Blocks this pace will dig out by reset are a shade darker. What gets mined depends on who's mining: Steve digs stone and turns up coal, iron, gold, redstone, lapis and diamonds; the zombie cobblestone, the spider mossy cobblestone, the enderman end stone (and carries a block off while Claude works, as endermen do), the wolf snowy grass, the iron golem iron ore, the creeper and the pig grass. The window maps onto the game's rules: at 60% your character gets hungry (no more hopping, as you can't sprint on low food, and it stops to eat: Steve bread, the pig a carrot, the wolf a porkchop); at 85% it flashes red now and then, taking starvation damage, the creeper's fuse fizzes white and the iron golem cracks, and night falls: a creeper creeps out on the blocks still standing and heads for the miner (a zombie, if your character is the creeper). Click it to knock it back; three hits and it's gone, leaving gunpowder or rotten flesh, and your character cheers. At 100% a creeper still there goes off, and your character sleeps in a bed until the reset. The reset is dawn: the blocks grow back left to right, experience orbs fly in, and a zombie left out burns in the sun. The week is ten hearts below, in half hearts; hearts this pace loses by the weekly reset get a white outline, and at two hearts they shake, as in the game. Hover any block or the hearts for the game's outline and purple-edged tooltip. The characters are drawn from the game's models (8×8 faces, real proportions): Steve, a creeper, a zombie, an enderman, a spider, a pig, a wolf (its tail drops as the window fills, the way a tamed wolf's shows its health) or an iron golem. *Not an official Minecraft product; not approved by or associated with Mojang or Microsoft.*
- **See it all in 16 seconds.** Run `/glowbar demo` to watch one whole 5-hour window: usage climbs, colors brighten, the mascot tires, runs out and cheers at the reset.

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

## Tutorial

First time? Here's everything in four steps — Glowbar also says this itself once, as a toast, the first time you open a Code session after installing or updating.

1. **The bars.** Two thin lines sit along the composer's top edge: the 5-hour window below, the weekly one above. Hover either for a card with exact percentages and reset times; click the bars to keep that card open instead of it fading when you move away.
2. **Watch the mascot.** Its energy is your 5-hour window: lively (under 60%) → drowsy (60%+) → sweating and pacing (85%+) → flat out with an empty battery (100%) → cheering at the reset.
3. **Settings.** Click the mascot. It opens right beside the composer, every setting on one page, and each choice applies the moment you click it. The first row, **Style**, sets a mascot and colors together (Claude, Codex, Firefly, Minecraft); Mascot and Colors pick them separately. Minecraft turns the bars into a mine and ten hearts, and adds a Character row.
4. **See it all at once.** Run `/glowbar demo` to watch a whole window in 16 seconds. Run `/glowbar tutorial` any time to get this same walkthrough as text.

## Settings

Click the mascot. That's it: the settings card opens beside the composer, every setting on one page in a normal-width window, and each choice applies at once. **‹ Usage** shows your usage, **✕** or another click on the mascot closes it. **⚙ Settings** on the usage card, `/glowbar` and right-click → **Glowbar settings** open the same card. In a narrow window settings take two pages (**1/2 ›**); if the window is too small for the card, `/glowbar` opens a side pane. Changes apply at once and are kept across sessions.

| Setting | Choices |
| --- | --- |
| Style | Claude (default: crab, orange) · Codex (robot, blue) · Firefly (firefly, mono) · Minecraft (Steve, mining) — sets a mascot and a palette together |
| Character | Under Minecraft: Steve · Creeper · Zombie · Enderman · Spider · Pig · Wolf · Iron Golem |
| Mascot | Crab (default) · Firefly · Robot · Hide |
| Size | Small · Medium · Large |
| Motion | On · Off |
| Colors | Orange (default) · Auto (follows your Claude theme) · Blue · Mono · Minecraft (blocks being mined, and hearts) |
| Bars | Thin · Medium · Thick (under Minecraft: the size of the blocks) |
| Ends | How far the bars stop short of the composer's corners |
| Pace alert | On · Off: one toast when the 5-hour window will run out within the hour |
| Language | System · 中文 · English |

## Codex

On Codex, Glowbar is blue and its mascot is the robot. Sign in to Codex with your ChatGPT account first.

### A · Usage panel (recommended)

1. Get Glowbar somewhere you'll keep it:
   ```bash
   git clone https://github.com/LucasYanzy/glowbar.git
   ```
2. Register it as a local plugin marketplace, from the folder that holds the clone:
   ```bash
   codex plugin marketplace add "$PWD/glowbar"
   ```
3. Open Codex → **Plugins**, find **Glowbar** and install it. Restart Codex if it isn't listed yet.
4. In a new local chat, say **"open Glowbar"**. A panel shows 5-hour and weekly rings with reset times, in light or dark to match your system.

### B · Bars in the composer (experimental)

Codex's plugin interface can't draw inside its composer yet, so this route uses [Codex Script Loader](https://github.com/JHees/codex-script-loader).

1. Install Codex Script Loader by its own guide.
2. **macOS:** Loader 0.6.4 looks for `Codex.app`, but the desktop app is now `ChatGPT.app`. From the loader's source folder, apply the patch:
   ```bash
   git apply /path/to/glowbar/experimental/codex-script-loader/macos-chatgpt.patch
   ```
3. Download **Glowbar-Codex-Composer.zip** from the [latest release](https://github.com/LucasYanzy/glowbar/releases/latest). On Windows, install the ZIP from Codex's Script-Loader settings page. On macOS, unzip it and run the loader's `install` command on the folder.
4. Quit ChatGPT (⌘Q), then start it through the loader. Blue bars and the robot appear along the composer and follow Codex's own light/dark setting; options are under Settings → Glowbar.

## Privacy

- **No network.** Glowbar makes no requests. Claude limits come from your own Claude Code session; Codex limits come from the local Codex app server.
- **No account, no keys.**
- **A tiny local cache** in `~/Library/Application Support/Glowbar` so a new session shows numbers right away.

## How it works

Claude Code reports your rate limits to each session. Glowbar is a Claude Code plugin that reads them through the plugin API (`session.measure`) and draws in the space beside the composer (`BesidePrompt`). The mascots are small pixel sprites drawn with the same API. A bundled MCP server answers "show my usage" with the same numbers, which is handy in the terminal, and serves the usage panel (`server/dashboard.html`) to any MCP client that can render a tool's UI resource — not only Claude Desktop and Codex.

## Development

```bash
./build-plugin.sh                             # builds dist/Glowbar.mcpb, the Claude Desktop usage card
node --test plugin-tests/*.cjs                # MCP server test
claude plugin validate plugin
CLAUDE_CODE_ENABLE_FUNCTION_HOOKS=1 claude plugin test plugin
python3 scripts/make-art.py                   # redraws the icon and preview image
python3 -m http.server -d docs 4173           # the website, at http://localhost:4173
scripts/bump-version.sh --check               # every manifest agrees on one version
scripts/bump-version.sh 2.18.0                # ...and a way to set them all at once
node scripts/build-site.mjs                   # ships the Minecraft drawing code to the website (docs/minecraft.js)
```

Adding support for another host? See [`docs/porting-to-a-new-harness.md`](docs/porting-to-a-new-harness.md) — short version: a host only gets real numbers if it exposes a usage signal Glowbar can read, and every host's manifest points at the same `server/` and `plugin/skills/glowbar/SKILL.md` rather than forking them.

## Also by the author

[**Afterimage**](https://github.com/LucasYanzy/afterimage): see what Claude Code and Codex compaction summarized away, search it, and bring the original turns back.

## License

MIT. Glowbar is an independent project and is not affiliated with Anthropic or OpenAI.
