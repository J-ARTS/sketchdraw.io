import { cp, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test';

import { stopElectron } from './helpers/stop-electron';
import { applyCommand, createDocument, createElement, serializeDocument } from '../../src/domain/index';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
function cleanElectronEnv(): Record<string, string> {
  return Object.fromEntries(Object.entries(process.env).filter((entry): entry is [string, string] =>
    typeof entry[1] === 'string' && !/^(ELECTRON_RUN_AS_NODE|ELECTRON_DISABLE_SANDBOX|NODE_OPTIONS|NODE_PATH|SKETCHDRAW_.*)$/i.test(entry[0]),
  ));
}
function documentText(title: string, kind: 'rectangle' | 'ellipse'): string {
  return serializeDocument(applyCommand(createDocument(title), { type: 'add', elements: [createElement(kind, { id: `${kind}-1`, x: 100, y: 100, width: 160, height: 90 })] }));
}

test('the built app opens the .sketchdraw file it is started with and the file that is opened with it (#322)', async () => {
  test.setTimeout(60_000);
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'sketchdraw-open-file-')));
  let app: ElectronApplication | undefined;
  try {
    // The exact built product; the launcher only isolates app data.
    for (const dir of ['dist', 'dist-electron', 'dist-mcp']) await cp(path.join(projectRoot, dir), path.join(root, dir), { recursive: true });
    await writeFile(path.join(root, 'package.json'), JSON.stringify({ name: 'sketchdraw-open-file-test', version: '0.0.0', main: 'entry.cjs' }));
    await writeFile(path.join(root, 'entry.cjs'), "const {app}=require('electron');const path=require('node:path');app.setPath('userData',path.join(__dirname,'profile'));app.setPath('sessionData',path.join(__dirname,'session'));require('./dist-electron/main.cjs');");
    const files = path.join(root, 'documents with space');
    await mkdir(files);
    const first = path.join(files, 'Startplan.sketchdraw');
    const second = path.join(files, 'Altplan.sketchdraw.json');
    const broken = path.join(files, 'Kaputt.sketchdraw');
    const firstText = documentText('Startplan', 'rectangle');
    const secondText = documentText('Altplan', 'ellipse');
    await writeFile(first, firstText);
    await writeFile(second, secondText);
    await writeFile(broken, `rm${documentText('Kaputt', 'rectangle')}`);

    // Windows and Linux hand the file to the process as an argument.
    app = await electron.launch({ args: [root, first], env: cleanElectronEnv(), chromiumSandbox: true, timeout: 15_000 });
    const electronApp = app;
    // What the main process writes: a start with a file must not leave an error of the agent access behind.
    const mainLog: string[] = [];
    electronApp.process().stderr?.on('data', (chunk: Buffer) => mainLog.push(chunk.toString('utf8')));
    const page = await electronApp.firstWindow();
    const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
    const canvas = page.getByTestId('whiteboard-canvas');
    await expect(canvas).toBeVisible();
    await expect(canvas.locator('[data-kind="rectangle"]')).toHaveCount(1);
    await expect(page.getByTestId('document-title')).toHaveValue('Startplan');
    // The file is the saved file of the window: nothing is unsaved.
    await expect(page.getByTestId('save-status')).toHaveAttribute('data-status', 'saved');
    // The file is handed out once; a renderer cannot read it again or ask for another path.
    expect(await page.evaluate(() => new Promise<number>(resolve => {
      let seen = 0; const off = window.sketchdraw!.onOpenFile!(() => { seen += 1; });
      setTimeout(() => { off(); resolve(seen); }, 300);
    }))).toBe(0);

    // macOS hands a double-clicked file to the running app through open-file. The old ending opens the same way.
    const emit = (file: string) => electronApp.evaluate(({ app }, value) => { app.emit('open-file', { preventDefault() {} }, value); }, file);
    await emit(second);
    await expect(canvas.locator('[data-kind="ellipse"]')).toHaveCount(1);
    await expect(canvas.locator('[data-kind="rectangle"]')).toHaveCount(0);
    await expect(page.getByTestId('document-title')).toHaveValue('Altplan');

    // A change makes the document unsaved: the next file asks first, and cancelling keeps the document.
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('ControlOrMeta+d');
    await expect(canvas.locator('[data-kind="ellipse"]')).toHaveCount(2);
    await emit(first);
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Abbrechen', exact: true }).click();
    await expect(canvas.locator('[data-kind="ellipse"]')).toHaveCount(2);
    await page.keyboard.press('ControlOrMeta+z');
    await expect(canvas.locator('[data-kind="ellipse"]')).toHaveCount(1);

    // A file that is no document, and paths that are no document files, change nothing.
    // The undone change still counts as unsaved, so the question comes first; the broken file is refused after it.
    await emit(broken);
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Verwerfen', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Meldungen' }).locator('.notice.error').filter({ hasText: /JSON/ })).toHaveCount(1);
    for (const other of [path.join(root, 'package.json').replace(/\.json$/, '.txt'), '/etc/hosts', '--plan.sketchdraw', 'https://example.org/plan.sketchdraw']) await emit(other);
    await page.waitForTimeout(300);
    await expect(canvas.locator('[data-kind="ellipse"]')).toHaveCount(1);
    await expect(page.getByTestId('document-title')).toHaveValue('Altplan');
    // Nothing was written to the files that were opened.
    expect(await readFile(first, 'utf8')).toBe(firstText);
    expect(await readFile(second, 'utf8')).toBe(secondText);
    expect(errors).toEqual([]);
    // The empty document the window starts with is registered for agent access and replaced at once by the file.
    // That registration is outdated, not failed: main reports no error, and the opened documents are registered.
    await page.waitForTimeout(500);
    expect(mainLog.join('')).not.toContain('Error occurred in handler');
  } finally {
    if (app) await stopElectron(app);
    await rm(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  }
});
