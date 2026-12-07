import path from 'node:path';

/**
 * Documents the operating system hands to the app (#322): a file the app is started with (Windows, Linux) or that
 * is opened with it (macOS). The own ending is `.sketchdraw`; a document is JSON, so `.sketchdraw.json` and
 * `.json` are taken as well. Whether a file really is a document is decided when it is read and validated.
 */
export const DOCUMENT_FILE_EXTENSION = '.sketchdraw';
const DOCUMENT_ENDINGS = [DOCUMENT_FILE_EXTENSION, '.json'] as const;
const MAX_PATH_LENGTH = 4096;

/** A path that may name a document: one of the known endings, no control characters, not a link or an option. */
export function isDocumentPath(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > MAX_PATH_LENGTH) return false;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f]/.test(value) || value.startsWith('-') || /^[a-z][a-z0-9+.-]+:\/\//i.test(value)) return false;
  const name = path.basename(value).toLowerCase();
  return DOCUMENT_ENDINGS.some((ending) => name.length > ending.length && name.endsWith(ending));
}

/**
 * The document among the arguments of the process, as an absolute path, or null. A packaged app gets its
 * arguments after the program; a development run has the script of the app before them.
 */
export function documentPathFromArguments(argv: readonly string[], packaged: boolean, cwd: string = process.cwd()): string | null {
  const candidates = argv.slice(packaged ? 1 : 2);
  // The last one wins: tools that start the app put the file at the end.
  for (let index = candidates.length - 1; index >= 0; index -= 1) {
    const candidate = candidates[index];
    if (isDocumentPath(candidate)) return path.resolve(cwd, candidate);
  }
  return null;
}
