import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { verifyDeveloperIdSignature } from './mac-signing.mjs';
import { cleanSmokeEnvironment, defaultRunElectronBuilder, PROJECT_ROOT } from './release.mjs';

function signLocalApp() {
  if (process.platform !== 'darwin') throw new Error('Local macOS signing requires a Mac.');
  const env = { ...process.env };
  if (!env.CSC_LINK?.trim()) {
    delete env.CSC_LINK;
    const listing = execFileSync('/usr/bin/security', ['find-identity', '-v', '-p', 'codesigning'], { encoding: 'utf8' });
    const selector = (env.CSC_NAME || '').trim().replace(/^Developer ID Application:\s*/, '');
    const identities = listing.split('\n').filter(line => line.includes('"Developer ID Application:') && line.includes(selector));
    if (identities.length !== 1) {
      throw new Error(identities.length
        ? 'Multiple Developer ID Application identities match. Set CSC_NAME to the SHA-1 fingerprint of the desired certificate.'
        : 'No matching Developer ID Application identity is available. Install it with its private key in your login keychain.');
    }
    const fingerprint = /\b([\dA-F]{40})\b/i.exec(identities[0]);
    if (!fingerprint) throw new Error('Unable to read the signing identity fingerprint from the keychain.');
    env.CSC_NAME = fingerprint[1];
  }
  delete env.GH_TOKEN;
  delete env.GITHUB_TOKEN;
  execFileSync('npm', ['run', 'build'], { cwd: PROJECT_ROOT, stdio: 'inherit', env: cleanSmokeEnvironment(env) });
  const output = 'release/local-signed';
  defaultRunElectronBuilder(['--mac', 'dir', '--arm64', '--config', 'electron-builder.json', '--publish', 'never',
    '-c.forceCodeSigning=true', '-c.mac.type=distribution', '-c.mac.notarize=false', `-c.directories.output=${output}`], { env });
  const app = resolve(PROJECT_ROOT, output, 'mac-arm64/Sketchdraw.app');
  const teamId = verifyDeveloperIdSignature(app, { kind: 'app' });
  console.log(`Verified Developer ID Application signature (team ${teamId}): ${app}`);
}

try {
  signLocalApp();
} catch (error) {
  console.error(`[mac-signing] ${error.message}`);
  process.exitCode = 1;
}
