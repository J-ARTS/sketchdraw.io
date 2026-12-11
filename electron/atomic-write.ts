import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export interface AtomicWriteOptions {
  /** POSIX file permissions for the newly written file (default `0o600`). */
  mode?: number;
  /** Optional check executed right before the final atomic rename (e.g. optimistic concurrency check). */
  beforeRename?: () => Promise<void>;
}

const WIN32_RENAME_RETRIES = 4;
const WIN32_RENAME_RETRY_MS = 25;

/**
 * Writes `contents` atomically to `targetPath` using an exclusively created temporary sibling (`wx`),
 * explicit `fsync`, and atomic `rename`.
 */
export async function atomicWriteFile(
  targetPath: string,
  contents: string | Buffer,
  options: AtomicWriteOptions = {},
): Promise<void> {
  const mode = options.mode ?? 0o600;
  const directory = path.dirname(targetPath);
  await fs.mkdir(directory, { recursive: true });
  const tempPath = path.join(directory, `.${path.basename(targetPath)}.${process.pid}.${randomUUID()}.tmp`);
  let renamed = false;
  try {
    const handle = await fs.open(tempPath, 'wx', mode);
    try {
      if (typeof contents === 'string') {
        await handle.writeFile(contents, 'utf8');
      } else {
        await handle.writeFile(contents);
      }
      await handle.sync();
    } finally {
      await handle.close();
    }
    if (process.platform !== 'win32') {
      await fs.chmod(tempPath, mode);
    }
    if (options.beforeRename) {
      await options.beforeRename();
    }
    await renameWithWin32Retry(tempPath, targetPath);
    renamed = true;
  } finally {
    if (!renamed) {
      await fs.rm(tempPath, { force: true }).catch(() => undefined);
    }
  }
}

async function renameWithWin32Retry(source: string, target: string): Promise<void> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      await fs.rename(source, target);
      return;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException | undefined)?.code;
      const retryable = process.platform === 'win32' && (code === 'EPERM' || code === 'EBUSY' || code === 'EACCES');
      if (!retryable || attempt >= WIN32_RENAME_RETRIES) throw error;
      await new Promise((resolve) => setTimeout(resolve, WIN32_RENAME_RETRY_MS * (attempt + 1)));
    }
  }
}
