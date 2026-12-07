import { spawnSync } from 'node:child_process';
import { verifyDeveloperIdSignature } from './mac-signing.mjs';

function authorizationArgs(env) {
  // Match the credential precedence of electron-builder for the .app inside this image.
  if (env.APPLE_ID && env.APPLE_APP_SPECIFIC_PASSWORD && env.APPLE_TEAM_ID) {
    return ['--apple-id', env.APPLE_ID, '--password', env.APPLE_APP_SPECIFIC_PASSWORD, '--team-id', env.APPLE_TEAM_ID];
  }
  if (env.APPLE_API_KEY && env.APPLE_API_KEY_ID && env.APPLE_API_ISSUER) {
    return ['--key', env.APPLE_API_KEY, '--key-id', env.APPLE_API_KEY_ID, '--issuer', env.APPLE_API_ISSUER];
  }
  if (env.APPLE_KEYCHAIN_PROFILE) {
    const args = ['--keychain-profile', env.APPLE_KEYCHAIN_PROFILE];
    if (env.APPLE_KEYCHAIN) args.push('--keychain', env.APPLE_KEYCHAIN);
    return args;
  }
  throw new Error('Missing Apple notarization credentials for the disk image.');
}

export function notarizeMacDmg(dmgPath, env, { verify = verifyDeveloperIdSignature, spawn = spawnSync } = {}) {
  const credentials = authorizationArgs(env);
  const teamId = verify(dmgPath, { kind: 'dmg' });
  if (env.APPLE_TEAM_ID && teamId !== env.APPLE_TEAM_ID) {
    throw new Error('The disk image signature belongs to a different Apple team.');
  }

  // Native tools may echo their command or account in diagnostics. Report only
  // the status and the submission UUID, which can be used to request the Apple log.
  const options = { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] };
  const submission = spawn('/usr/bin/xcrun', [
    'notarytool', 'submit', dmgPath, '--wait', '--output-format', 'json', ...credentials
  ], options);
  let response;
  try {
    response = JSON.parse(submission.stdout);
  } catch {
    throw new Error('Apple notarytool returned no usable submission result for the disk image.');
  }
  if (submission.error || submission.status !== 0 || response?.status !== 'Accepted') {
    const id = typeof response?.id === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(response.id)
      ? ` (submission ${response.id})` : '';
    throw new Error(`Apple did not accept the disk image for notarization${id}.`);
  }
  const ticket = spawn('/usr/bin/xcrun', ['stapler', 'staple', dmgPath], options);
  if (ticket.error || ticket.status !== 0) {
    throw new Error('Apple accepted the disk image but stapler could not attach its notarization ticket.');
  }
}
