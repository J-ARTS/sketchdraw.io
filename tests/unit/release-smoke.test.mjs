import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { verifyDeveloperIdSignature, verifyMacReleaseSigning } from '../../scripts/mac-signing.mjs';
import { cleanSmokeEnvironment, EXPECTED_MCP_TOOLS, extractInstaller, runInstallerSmoke, smokeMcpCli, withDeadline } from '../../scripts/release-installer-smoke.mjs';

function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'release smoke unit '));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}
function write(path, text = 'fixture') { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text); }

const dmgPath = '/artifacts with spaces/Sketchdraw.dmg';
const appPath = '/copied from image/Sketchdraw.app';
const signatureDetails = 'CodeDirectory v=20500 size=520 flags=0x10000(runtime) hashes=20+7\nTeamIdentifier=01234ABCDE\n';

test('release signing checks the image and extracted hardened app with Developer ID, stapler and Gatekeeper', () => {
  const calls = [];
  const evidence = verifyMacReleaseSigning({ dmgPath, appPath, run(command, args) {
    calls.push([command, ...args]);
    return args[0] === '--display' ? signatureDetails : '';
  } });
  assert.deepEqual(evidence, { teamId: '01234ABCDE', developerIdApplication: true, dmgVerified: true, appVerified: true, notarized: true });
  const requirement = '-R=anchor apple generic and certificate leaf[field.1.2.840.113635.100.6.1.13] exists';
  assert.deepEqual(calls, [
    ['/usr/bin/codesign', '--verify', '--strict', requirement, dmgPath],
    ['/usr/bin/codesign', '--display', '--verbose=4', dmgPath],
    ['/usr/bin/codesign', '--verify', '--strict', '--deep', requirement, appPath],
    ['/usr/bin/codesign', '--display', '--verbose=4', appPath],
    ['/usr/bin/xcrun', 'stapler', 'validate', dmgPath],
    ['/usr/bin/xcrun', 'stapler', 'validate', appPath],
    ['/usr/sbin/spctl', '--assess', '--type', 'open', '--context', 'context:primary-signature', dmgPath],
    ['/usr/sbin/spctl', '--assess', '--type', 'execute', appPath]
  ]);
});

test('missing team or hardened runtime, another signer, and rejected Apple verification fail the signing gate', () => {
  for (const [invalid, error] of [
    [signatureDetails.replace('01234ABCDE', 'not set'), /Missing Apple signing team/],
    [signatureDetails.replace('(runtime)', '(adhoc)'), /Missing hardened runtime/],
    [signatureDetails.replace('01234ABCDE', 'ABCDE01234'), /different signing teams/]
  ]) {
    assert.throws(() => verifyMacReleaseSigning({ dmgPath, appPath, run: (_command, args) =>
      args.at(-1) === appPath ? invalid : signatureDetails }), error);
  }
  for (const target of [appPath, dmgPath]) {
    for (const step of ['--verify', 'stapler', '--assess']) {
      assert.throws(() => verifyMacReleaseSigning({ dmgPath, appPath, run(_command, args) {
        if (args.at(-1) === target && args[0] === step) throw new Error('Rejected by Apple tool');
        return signatureDetails;
      } }), /Rejected by Apple tool/);
    }
  }
});

test('codesign rejects the actual adhoc-signed macOS executable in the signing-only path', {
  skip: process.platform !== 'darwin'
}, t => {
  const target = join(fixture(t), 'adhoc');
  copyFileSync('/usr/bin/true', target);
  execFileSync('/usr/bin/codesign', ['--force', '--sign', '-', target], { stdio: 'pipe' });
  assert.throws(() => verifyDeveloperIdSignature(target, { kind: 'app' }), /codesign --verify failed/);
});

test('DMG detach occurs even when copying the actual mounted app fails', t => {
  const directory = fixture(t);
  const calls = [];
  assert.throws(() => extractInstaller({ platformKey: 'mac', installerPath: '/fixture.dmg', directory,
    run(command, args) {
      calls.push([command, ...args]);
      if (command === 'hdiutil' && args[0] === 'attach') mkdirSync(join(directory, 'mounted/Sketchdraw.app'));
      if (command === 'ditto') throw new Error('Copy failed');
      return '';
    } }), /Copy failed/);
  assert.deepEqual(calls.at(-1), ['hdiutil', 'detach', join(directory, 'mounted')]);
});

test('DMG copy failure survives a second detach failure, while detach alone fails the smoke', t => {
  const primary = new Error('Copy failed');
  const secondary = new Error('Detach failed');
  const warning = t.mock.method(console, 'warn', () => {});
  for (const copyFails of [true, false]) {
    const directory = fixture(t);
    const calls = [];
    assert.throws(() => extractInstaller({ platformKey: 'mac', installerPath: '/fixture.dmg', directory,
      run(command, args) {
        calls.push([command, ...args]);
        if (command === 'hdiutil' && args[0] === 'attach') mkdirSync(join(directory, 'mounted/Sketchdraw.app'));
        if (command === 'ditto' && copyFails) throw primary;
        if (command === 'hdiutil' && args[0] === 'detach') throw secondary;
        return '';
      } }), error => error === (copyFails ? primary : secondary));
    assert.deepEqual(calls.at(-1), ['hdiutil', 'detach', join(directory, 'mounted')]);
  }
  assert.equal(warning.mock.callCount(), 1);
});

test('MCP initialize failure survives close failure; close failure alone still rejects', async t => {
  const primary = new Error('Initialize failed');
  const secondary = new Error('Close failed');
  const warning = t.mock.method(console, 'warn', () => {});
  // These test-owned prototype replacements are restored by node:test. No transport starts.
  const connect = t.mock.method(Client.prototype, 'connect', async () => { throw primary; });
  const close = t.mock.method(Client.prototype, 'close', async () => { throw secondary; });
  t.mock.method(Client.prototype, 'listTools', async () => ({ tools: EXPECTED_MCP_TOOLS.map(name => ({ name })) }));
  t.mock.method(Client.prototype, 'callTool', async () => ({ isError: true, structuredContent: { error: { code: 'ACCESS_DENIED' } } }));
  const options = { executablePath: 'unused-test-command', adapterPath: '/unused-adapter', cwd: process.cwd() };
  await assert.rejects(smokeMcpCli(options), error => error === primary);
  connect.mock.mockImplementation(async () => {});
  await assert.rejects(smokeMcpCli(options), error => error === secondary);
  assert.equal(close.mock.callCount(), 2);
  assert.equal(warning.mock.callCount(), 1);
});

test('installer extraction failure survives an unwritable report destination', async t => {
  const directory = fixture(t);
  const installerPath = join(directory, 'unused-installer'); write(installerPath);
  const primary = new Error('Extraction failed');
  const warning = t.mock.method(console, 'warn', () => {});
  const platformKey = { darwin: 'mac', win32: 'win', linux: 'linux' }[process.platform];
  await assert.rejects(runInstallerSmoke({ platformKey, installerPath, version: '0.1.0', commitSha: 'test',
    outputPath: join(directory, 'missing-parent', 'report.json'), run() { throw primary; } }), error => error === primary);
  assert.equal(warning.mock.callCount(), 1);
});

test('NSIS extraction only selects the actual nested x64 payload and preserves paths with spaces', t => {
  const directory = fixture(t);
  const calls = [];
  const result = extractInstaller({ platformKey: 'win', installerPath: 'C:\\artifacts with spaces\\setup.exe', directory,
    run(command, args) {
      calls.push([command, ...args]);
      if (args[0] === 'x' && args[1].endsWith('setup.exe')) write(join(directory, 'nsis/$PLUGINSDIR/app-64.7z'));
      else if (args[0] === 'x') {
        write(join(directory, 'Installed Sketchdraw/Sketchdraw.exe'));
        mkdirSync(join(directory, 'Installed Sketchdraw/resources'));
      }
      return '';
    } });
  assert.ok(result.executablePath.endsWith(join('Installed Sketchdraw', 'Sketchdraw.exe')));
  assert.ok(calls.some(call => call.includes(`-o${join(directory, 'Installed Sketchdraw')}`)));
  assert.equal(calls.filter(call => call[1] === 't').length, 2, 'Validate both outer installer and nested archive');
});

test('NSIS with no x64 payload and wrong-architecture DEB fail before start', t => {
  const directory = fixture(t);
  assert.throws(() => extractInstaller({ platformKey: 'win', installerPath: 'wrong.exe', directory,
    run() { return ''; } }), /exactly one x64/);
  const other = join(directory, 'other'); mkdirSync(other);
  assert.throws(() => extractInstaller({ platformKey: 'linux', installerPath: 'wrong.deb', directory: other,
    run() { return 'arm64\n'; } }), /amd64/);
});

test('native extraction rejects the previous header-only fake installer at the real production size', t => {
  const directory = fixture(t);
  const bytes = Buffer.alloc(1024 * 1024);
  const platformKey = { darwin: 'mac', win32: 'win', linux: 'linux' }[process.platform];
  assert.ok(platformKey, `Unsupported test platform ${process.platform}`);
  if (platformKey === 'mac') bytes.write('koly', bytes.length - 512);
  else if (platformKey === 'linux') { bytes.write('!<arch>\n'); bytes.write('debian-binary   ', 8); }
  else { bytes.write('MZ'); bytes.writeUInt32LE(128, 60); bytes.write('PE\0\0', 128); bytes.writeUInt16LE(0x14c, 132); }
  const installerPath = join(directory, 'fake-installer'); writeFileSync(installerPath, bytes);
  assert.throws(() => extractInstaller({ platformKey, installerPath, directory }));
});

test('smoke environment excludes inherited runtime overrides and signing credentials', () => {
  const actual = cleanSmokeEnvironment({ PATH: '/path', DISPLAY: ':99', HOME: '/home',
    NODE_OPTIONS: '--require malicious.js', NODE_PATH: '/other', ELECTRON_RUN_AS_NODE: '1',
    ELECTRON_DISABLE_SANDBOX: '1', ELECTRON_NO_ASAR: '1', SKETCHDRAW_DEV_SERVER_URL: 'http://external',
    GH_TOKEN: 'secret', GITHUB_TOKEN: 'secret', CSC_LINK: 'secret', APPLE_ID: 'secret' });
  assert.deepEqual(actual, { PATH: '/path', DISPLAY: ':99', HOME: '/home' });
});

test('bounded smoke operations reject startup failures and timeouts', async () => {
  await assert.rejects(withDeadline(Promise.reject(new Error('Launch failed')), 100, 'launch'), /Launch failed/);
  await assert.rejects(withDeadline(new Promise(() => {}), 5, 'launch'), /launch timed out/);
});
