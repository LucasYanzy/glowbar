# Porting Glowbar to a new host

Glowbar ships one manifest per host it supports, each a thin adapter over
shared code — never a copy of it. This doc says what that split is, what a
new host's manifest looks like, and the one hard requirement that limits
which hosts can actually show real numbers.

## The hard requirement, first

Glowbar shows *your account's* usage limits. It has exactly two ways to read
them today:

- **Claude Code** reports them to its own plugins through the engine API
  (`session.measure`, `$.session.usage()`). Any host that *is* Claude Code
  gets this for free.
- **Codex** doesn't expose a plugin API for this, so `server/usage.cjs`
  shells out to the locally installed Codex/ChatGPT desktop app and reads
  what it already knows.

That's it. There is no third source. A manifest for some other host — Cursor,
an IDE extension, a CLI agent, whatever — can only ever be useful if that
host *also* exposes a quota/limit signal Glowbar can read, either through its
own plugin API or through a local file/socket/CLI the way the Codex route
does. **Writing a manifest that points `glowbar_get` at a host with neither is
not an adaptation, it's a dead widget that always says "waiting for data."**
Check for a real signal before doing anything else below. If you find one,
`server/usage.cjs` needs a new reader for it (a function like
`getClaudeUsage()`/`getCodexUsage()`) before a manifest is worth writing.

## The two tiers

**Tier 1 — bars and mascot in the composer.** This needs a host plugin API
shaped like Claude Code's `BesidePrompt`/`Client` surfaces: draw arbitrary
absolute-positioned boxes next to the input, redraw them on a timer, read
pointer events. `plugin/hooks/*.ts(x)` is this tier, and it is Claude-Code-API
shaped by construction — porting it means reimplementing `register.tsx` and
every mascot's draw function against the new host's own drawing primitives,
not pointing a manifest at the existing files. Two files are already
host-neutral: `bar-layout.ts` (the grass-block and experience bars) and
`minecraft.ts` (the Minecraft cast) return plain rectangles and import nothing
at runtime; `scripts/build-site.mjs` already ships them to the website as
plain JavaScript, and a new host can reuse them the same way. The `experimental/` folder's
Codex route is the one other attempt at this, and it works by DOM-injecting
CSS/JS into the ChatGPT desktop app rather than a real plugin surface — treat
it as a precedent for "how far a host-chrome hack can go," not as a template
to copy.

**Tier 2 — the usage panel.** `server/index.cjs` + `server/dashboard.html`
is an MCP server with one tool, `glowbar_get`, that returns a UI resource
(`server/dashboard.html`). Any MCP client that can render a tool's UI resource can show this
panel, unmodified. This is the tier a new host's manifest almost always
means, and it's also the ceiling: no bars, no mascot, just the panel.

## What a Tier 2 manifest looks like

Every manifest below declares the same three things and implements none of
them itself — `server/index.cjs` is the only code that runs:

1. **Metadata**: name, version, description, author, license — copy the
   shape of `plugin/.codex-plugin/plugin.json`.
2. **An MCP server entry**, same shape as `plugin/.claude-mcp.json` /
   `plugin/codex.mcp.json`: `{"mcpServers": {"glowbar": {"command": ..., "args": [...]}}}`.
   Prefer the Codex file's form (a relative `./server/index.cjs` path plus an
   explicit `"cwd": "."`) over the Claude file's `${CLAUDE_PLUGIN_ROOT}`
   templating — that variable is Claude Code's own convention, not a
   cross-host standard, and the relative-path form needs nothing host-specific
   to resolve correctly.
3. **A skill pointer**, if the host has any such convention: point it at
   `plugin/skills/glowbar/SKILL.md`, unedited. That file's wording is already
   host-neutral ("call `glowbar_get`"), so every host shares the same one —
   never fork it to say something host-specific.

Add the new file as `plugin/.<host>-plugin/plugin.json` (or whatever file
name and location that host's own install mechanism expects — check its
docs, don't assume `.claude-plugin`'s shape is universal). Then:

- Register its version field in `.version-bump.json` so
  `scripts/bump-version.sh <version>` keeps it in sync with every other
  manifest instead of drifting the next time someone forgets it exists.
  `scripts/bump-version.sh --check` reports any manifest that's fallen out of
  sync.
- Add an install line to the README (both languages) under a new host
  subsection, next to Codex's.
- Say in your PR, explicitly, what local signal the host exposes and how you
  verified `glowbar_get` returns real numbers through it — not just that the
  manifest loads. A manifest that loads and shows "waiting for data" forever
  is not done.

## What never changes per host

- `server/index.cjs`, `server/usage.cjs`, `server/dashboard.html`,
  `plugin/skills/glowbar/SKILL.md` are shared. A host manifest points at
  these; it doesn't fork or wrap them. If a host genuinely needs different
  *behavior* (not just a different manifest shape), that's a sign the change
  belongs in the shared file behind a host check, not in a per-host copy.
- Glowbar's privacy stance (no network, no account, no telemetry) is not
  negotiable per host. A new reader in `usage.cjs` may read local state; it
  must not make a network request Glowbar doesn't already make.
