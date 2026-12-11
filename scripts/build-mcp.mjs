import { build } from 'esbuild';
import { access, mkdir, readFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const entry = path.join(root, 'src/mcp/server.ts');

try {
  await access(entry);
  const { version } = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
  const outDir = path.join(root, 'dist-mcp');
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  await build({
    // The adapter reports the app version it ships with.
    define: { __SKETCHDRAW_VERSION__: JSON.stringify(version) },
    entryPoints: [entry],
    outfile: path.join(outDir, 'server.cjs'),
    bundle: true,
    platform: 'node',
    target: 'node22',
    format: 'cjs',
    sourcemap: true,
    tsconfig: path.join(root, 'tsconfig.mcp.json'),
    logLevel: 'info',
  });
} catch (error) {
  console.error('[build:mcp] Unable to bundle the MCP adapter:', error);
  process.exitCode = 1;
}
