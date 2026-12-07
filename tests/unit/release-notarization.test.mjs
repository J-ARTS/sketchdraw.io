import assert from 'node:assert/strict';
import test from 'node:test';
import { notarizeMacDmg } from '../../scripts/notarize-mac-dmg.mjs';

const image = '/release/Sketchdraw disk image.dmg';
const team = 'EXAMPLE123';
const profile = { APPLE_KEYCHAIN_PROFILE: 'notary profile' };
const accepted = { status: 0, stdout: JSON.stringify({ status: 'Accepted' }) };

test('notarization verifies the signed image, waits for Apple and staples the same image', () => {
  for (const [env, expectedArgs] of [
    [profile, ['--keychain-profile', 'notary profile']],
    [{ ...profile, APPLE_KEYCHAIN: '/custom keychain' }, ['--keychain-profile', 'notary profile', '--keychain', '/custom keychain']],
    [{ APPLE_API_KEY: '/key path', APPLE_API_KEY_ID: 'KEYID', APPLE_API_ISSUER: 'test-issuer' },
      ['--key', '/key path', '--key-id', 'KEYID', '--issuer', 'test-issuer']],
    [{ APPLE_ID: 'tester@example.org', APPLE_APP_SPECIFIC_PASSWORD: 'example-password', APPLE_TEAM_ID: team },
      ['--apple-id', 'tester@example.org', '--password', 'example-password', '--team-id', team]]
  ]) {
    const calls = [];
    notarizeMacDmg(image, env, {
      verify(path, options) { calls.push(['verify', path, options.kind]); return team; },
      spawn(file, args) {
        calls.push([file, ...args]);
        return args[0] === 'notarytool' ? accepted : { status: 0 };
      }
    });
    assert.deepEqual(calls, [
      ['verify', image, 'dmg'],
      ['/usr/bin/xcrun', 'notarytool', 'submit', image, '--wait', '--output-format', 'json', ...expectedArgs],
      ['/usr/bin/xcrun', 'stapler', 'staple', image]
    ]);
  }
});

test('an unsigned image, wrong signing team or missing credentials never reaches Apple', () => {
  const spawn = () => assert.fail('Unexpected Apple submission');
  assert.throws(() => notarizeMacDmg(image, profile, { spawn, verify() { throw new Error('unsigned fixture'); } }), /unsigned fixture/);
  assert.throws(() => notarizeMacDmg(image, { ...profile, APPLE_TEAM_ID: team }, { spawn, verify: () => 'OTHER12345' }), /different Apple team/);
  assert.throws(() => notarizeMacDmg(image, { APPLE_ID: 'partial' }, { spawn }), /credentials/);
});

test('unsuccessful or malformed Apple responses cannot trigger stapling or expose credentials', () => {
  const id = '12345678-9abc-4def-8123-456789abcdef';
  for (const [reply, expected] of [
    [{ status: 0, stdout: JSON.stringify({ status: 'Invalid', id, message: 'sensitive' }) }, new RegExp(id)],
    [{ status: 1, stdout: accepted.stdout, stderr: 'sensitive' }, /did not accept/],
    [{ status: 0, stdout: 'sensitive' }, /no usable submission/],
    [{ status: null, error: new Error('sensitive') }, /no usable submission/],
    [{ status: 0, stdout: JSON.stringify({ status: 'In Progress', id: 'sensitive' }) }, /did not accept/]
  ]) {
    const calls = [];
    assert.throws(() => notarizeMacDmg(image, profile, {
      verify: () => team,
      spawn(_file, args) { calls.push(args[0]); return reply; }
    }), error => {
      assert.match(error.message, expected);
      assert.doesNotMatch(error.message, /sensitive/);
      return true;
    });
    assert.deepEqual(calls, ['notarytool']);
  }
});

test('an accepted submission with a failed staple aborts packaging', () => {
  assert.throws(() => notarizeMacDmg(image, profile, {
    verify: () => team,
    spawn(_file, args) { return args[0] === 'notarytool' ? accepted : { status: 65 }; }
  }), /could not attach/);
});
