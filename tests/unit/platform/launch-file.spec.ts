import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { documentPathFromArguments, DOCUMENT_FILE_EXTENSION, isDocumentPath } from '../../../electron/launch-file';
import { DocumentPersistenceService, type PersistenceDialogAdapter } from '../../../electron/persistence';
import { createDocument, serializeDocument } from '../../../src/domain/index';

// #322: `.sketchdraw` is the ending of a document; the app opens the file the operating system hands to it.
describe('which path is a document', () => {
  it('takes the own ending and the JSON endings, whatever their case', () => {
    expect(DOCUMENT_FILE_EXTENSION).toBe('.sketchdraw');
    for (const name of ['/home/a/plan.sketchdraw', 'C:\\Users\\a\\Plan.SKETCHDRAW', '/home/a/plan.sketchdraw.json', 'plan.json', './dir with space/über.sketchdraw']) expect(isDocumentPath(name)).toBe(true);
  });

  it('leaves out other files, options, links and names that are only an ending', () => {
    for (const value of ['/home/a/plan.svg', '/home/a/plan.sketchdraw.bak', '/home/a/sketchdraw', '.sketchdraw', '/home/a/.json', '--file=plan.sketchdraw', '-plan.sketchdraw',
      'sketchdraw://join#x.sketchdraw', 'https://example.org/plan.sketchdraw', 'file:///home/a/plan.sketchdraw', 'plan\n.sketchdraw', '', `${'a'.repeat(5000)}.sketchdraw`, null, 42, undefined]) expect(isDocumentPath(value)).toBe(false);
  });

  it('finds the document among the arguments of the process and makes its path absolute', () => {
    const cwd = path.resolve('/work/dir');
    // The installed app: the arguments follow the program.
    expect(documentPathFromArguments(['/opt/Sketchdraw/sketchdraw', 'plan.sketchdraw'], true, cwd)).toBe(path.join(cwd, 'plan.sketchdraw'));
    expect(documentPathFromArguments(['/opt/Sketchdraw/sketchdraw', '--no-sandbox', path.resolve('/data/plan.sketchdraw.json')], true, cwd)).toBe(path.resolve('/data/plan.sketchdraw.json'));
    // A start from the sources: the script of the app is not a document, even when it is named like one.
    expect(documentPathFromArguments(['/usr/bin/electron', '/src/app.json', 'plan.sketchdraw'], false, cwd)).toBe(path.join(cwd, 'plan.sketchdraw'));
    expect(documentPathFromArguments(['/usr/bin/electron', '/src/app.json'], false, cwd)).toBeNull();
    expect(documentPathFromArguments(['/opt/Sketchdraw/sketchdraw'], true, cwd)).toBeNull();
    expect(documentPathFromArguments(['/opt/Sketchdraw/sketchdraw', 'sketchdraw://join#abc', '--flag'], true, cwd)).toBeNull();
    // Several files: the last one is opened.
    expect(documentPathFromArguments(['app', 'a.sketchdraw', 'b.sketchdraw'], true, cwd)).toBe(path.join(cwd, 'b.sketchdraw'));
  });
});

describe('opening the document at a path', () => {
  let tempDir = '';
  const dialogs: PersistenceDialogAdapter = {
    showOpenDialog: async () => { throw new Error('no dialog is shown for a file that was handed over'); },
    showSaveDialog: async () => ({ canceled: true }),
  };
  beforeEach(async () => { tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'sketchdraw-launch-')); });
  afterEach(async () => { if (tempDir) await fs.rm(tempDir, { recursive: true, force: true }); });

  it('reads `.sketchdraw` and `.sketchdraw.json` alike and saves back to the same file', async () => {
    const text = serializeDocument(createDocument('Plan'));
    const service = new DocumentPersistenceService({ dialogs });
    for (const name of ['plan.sketchdraw', 'plan.sketchdraw.json', 'plan.json']) {
      const file = path.join(tempDir, name);
      await fs.writeFile(file, text, 'utf8');
      const opened = await service.openDocumentAtPath(file);
      expect(opened.status).toBe('opened');
      if (opened.status !== 'opened') continue;
      expect(opened.file.name).toBe(name);
      expect(opened.text).toBe(text);
      const next = serializeDocument(createDocument('Plan 2'));
      const saved = await service.saveDocument({ mode: 'save', text: next, suggestedName: 'Plan 2.sketchdraw', handleId: opened.file.handleId, expectedVersionToken: opened.file.versionToken });
      expect(saved.status).toBe('saved');
      expect(await fs.readFile(file, 'utf8')).toBe(next);
      expect((await fs.readdir(tempDir)).filter((entry) => entry.startsWith('plan'))).toContain(name);
    }
  });

  it('answers with an error for a file that is no document, a folder, a missing file and an empty path', async () => {
    const service = new DocumentPersistenceService({ dialogs });
    // Two stray letters before the JSON, as an editor may leave them.
    const broken = path.join(tempDir, 'broken.sketchdraw');
    await fs.writeFile(broken, `rm${serializeDocument(createDocument('Plan'))}`, 'utf8');
    expect(await service.openDocumentAtPath(broken)).toMatchObject({ status: 'error' });
    const other = path.join(tempDir, 'other.json');
    await fs.writeFile(other, JSON.stringify({ name: 'not a document' }), 'utf8');
    expect(await service.openDocumentAtPath(other)).toMatchObject({ status: 'error' });
    const folder = path.join(tempDir, 'folder.sketchdraw');
    await fs.mkdir(folder);
    expect(await service.openDocumentAtPath(folder)).toMatchObject({ status: 'error', code: 'IS_DIRECTORY' });
    expect(await service.openDocumentAtPath(path.join(tempDir, 'missing.sketchdraw'))).toMatchObject({ status: 'error', code: 'FILE_NOT_FOUND' });
    expect(await service.openDocumentAtPath('')).toMatchObject({ status: 'error' });
    expect(await service.openDocumentAtPath('a\0b.sketchdraw')).toMatchObject({ status: 'error' });
  });

  it('refuses a document that is larger than the limit before it is read into the window', async () => {
    const file = path.join(tempDir, 'large.sketchdraw');
    await fs.writeFile(file, serializeDocument(createDocument('Plan')), 'utf8');
    const service = new DocumentPersistenceService({ dialogs, maxDocumentBytes: 16 });
    expect(await service.openDocumentAtPath(file)).toMatchObject({ status: 'error', code: 'DOCUMENT_TOO_LARGE' });
  });
});
