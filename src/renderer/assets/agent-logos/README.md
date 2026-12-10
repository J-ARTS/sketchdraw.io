# Agent logos

The settings show a white tile for each agent under "AI agents" (#325). If a file with the agent ID as its name is located here, it appears in the tile; otherwise the tile shows the initial letter. No file is located here yet.

| Agent | File name |
| --- | --- |
| Claude Code | `claude.svg` or `claude.png` |
| Codex | `codex.svg` or `codex.png` |
| Antigravity | `antigravity.svg` or `antigravity.png` |
| OpenCode | `opencode.svg` or `opencode.png` |
| Hermes | `hermes.svg` or `hermes.png` |

- SVG is preferred if both formats are present. Square files with a transparent background fit best; the file is fitted unchanged and undistorted.
- Only the **official, unmodified** files from the manufacturers belong here. They are third-party trademarks: before placing them, check the respective terms of use and record the source, license or trademark policy, and retrieval date in `THIRD_PARTY_ICONS.md`.
- The files are bundled at build time; a restart of `npm run dev:electron` or a new build displays them.
