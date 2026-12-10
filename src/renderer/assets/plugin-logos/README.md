# Plugin logos

The plugin settings show a white tile for each plugin. If a file with the plugin ID as its name is located here, it appears in the tile; otherwise the tile shows the initial letter. Currently `git.svg` and `jira.svg` are located here; their origin and conditions are in `THIRD_PARTY_ICONS.md`.

| Plugin | File name |
| --- | --- |
| Git | `git.svg` or `git.png` |
| Jira | `jira.svg` or `jira.png` |

- SVG is preferred if both formats are present. Square files with a transparent background fit best; the file is fitted unchanged and undistorted.
- Only the **official, unmodified** files from the manufacturers belong here. They are third-party trademarks: before placing them, check the respective terms of use and record the source, license or trademark policy, and retrieval date in `THIRD_PARTY_ICONS.md`.
- The files are bundled at build time; a restart of `npm run dev:electron` or a new build displays them (#165).
