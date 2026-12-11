// Shared release verification contract between scripts/release.mjs and scripts/release-installer-smoke.mjs.
export const REQUIRED_BUNDLES = [
  'dist/index.html',
  'dist-electron/main.cjs',
  'dist-electron/preload.cjs',
  'dist-mcp/server.cjs',
];

export const SHIPPED_SKILL = 'skills/sketchdraw-desktop/SKILL.md';

export const EXPECTED_MCP_TOOLS = [
  'sketchdraw_read_document',
  'sketchdraw_find_elements',
  'sketchdraw_analyze_document',
  'sketchdraw_apply_commands',
  'sketchdraw_read_code',
  'sketchdraw_apply_code',
  'sketchdraw_save',
  'sketchdraw_search_library',
  'sketchdraw_render_page',
];
