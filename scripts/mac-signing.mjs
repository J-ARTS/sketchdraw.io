import { spawnSync } from 'node:child_process';

// Apple’s Developer ID Application certificate extension distinguishes direct distribution
// from development, App Store, and installer certificates, even on a trusted Apple chain.
const developerIdRequirement = '-R=anchor apple generic and certificate leaf[field.1.2.840.113635.100.6.1.13] exists';

export class MacSigningVerificationError extends Error {}

function runAppleTool(command, args) {
  const { status, error, stdout, stderr } = spawnSync(command, args, {
    encoding: 'utf8', timeout: 120_000, stdio: ['ignore', 'pipe', 'pipe']
  });
  if (status !== 0 || error) {
    const reason = error?.message ?? (stderr || stdout || `exit ${status}`).trim();
    throw new MacSigningVerificationError(`${command} ${args[0]} failed for ${args.at(-1)}: ${reason}`);
  }
  // codesign --display writes the CodeDirectory and TeamIdentifier to standard error.
  return `${stdout}\n${stderr}`;
}

export function verifyDeveloperIdSignature(path, { kind, run = runAppleTool }) {
  if (kind !== 'app' && kind !== 'dmg') throw new TypeError('Expected app or dmg for signature verification.');
  const options = kind === 'app' ? ['--deep'] : [];
  run('/usr/bin/codesign', ['--verify', '--strict', ...options, developerIdRequirement, path]);
  const details = run('/usr/bin/codesign', ['--display', '--verbose=4', path]);
  const teamId = /^TeamIdentifier=([A-Z0-9]{10})$/m.exec(details)?.[1];
  if (!teamId) throw new MacSigningVerificationError(`Missing Apple signing team on ${path}`);
  if (kind === 'app' && !/^CodeDirectory .+ flags=0x[\da-f]+\([^)]*\bruntime\b[^)]*\)/mi.test(details)) {
    throw new MacSigningVerificationError(`Missing hardened runtime on ${path}`);
  }
  return teamId;
}

/**
 * A release that was started on request without Apple credentials: the application must at least carry an intact
 * ad hoc signature (Apple silicon refuses to run anything else). It is neither Developer ID signed nor notarized,
 * and the evidence says exactly that.
 */
export function verifyAdHocMacRelease({ appPath, run = runAppleTool }) {
  run('/usr/bin/codesign', ['--verify', '--deep', '--strict', appPath]);
  const details = run('/usr/bin/codesign', ['--display', '--verbose=4', appPath]);
  if (!/^Signature=adhoc$/m.test(details)) {
    throw new MacSigningVerificationError(`Expected an ad hoc signature on ${appPath}`);
  }
  return { adHoc: true, developerIdApplication: false, dmgVerified: false, appVerified: true, notarized: false };
}

export function verifyMacReleaseSigning({ dmgPath, appPath, run = runAppleTool }) {
  const teamId = verifyDeveloperIdSignature(dmgPath, { kind: 'dmg', run });
  if (verifyDeveloperIdSignature(appPath, { kind: 'app', run }) !== teamId) {
    throw new MacSigningVerificationError('The macOS disk image and its application have different signing teams.');
  }
  run('/usr/bin/xcrun', ['stapler', 'validate', dmgPath]);
  run('/usr/bin/xcrun', ['stapler', 'validate', appPath]);
  run('/usr/sbin/spctl', ['--assess', '--type', 'open', '--context', 'context:primary-signature', dmgPath]);
  run('/usr/sbin/spctl', ['--assess', '--type', 'execute', appPath]);
  return { teamId, developerIdApplication: true, dmgVerified: true, appVerified: true, notarized: true };
}
