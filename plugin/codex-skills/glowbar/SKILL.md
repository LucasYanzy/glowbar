---
name: glowbar
description: Open the Glowbar dashboard to view Codex subscription quotas, consumption percentages, and 5h and 1w reset times.
---

When asked to show usage, call the Glowbar MCP tool `glowbar_get` directly. The tool result carries the interactive panel. Report a short summary with observed values only if the user asks for text or the client doesn't display the panel. Preserve missing windows, data freshness, and reset timestamps. Never start another assistant session to obtain usage.
