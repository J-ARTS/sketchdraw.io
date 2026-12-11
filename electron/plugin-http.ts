/**
 * Shared HTTP safety helpers for Electron main-process plugin clients (Atlassian, Azure Boards, Azure Wiki).
 * Enforces hard request timeouts and bounded streaming body reads so a hostile or misconfigured remote server
 * cannot stall queues or exhaust main-process memory before size checks run.
 */

export const DEFAULT_PLUGIN_REQUEST_TIMEOUT_MS = 20_000;

export function combineAbortSignal(timeoutMs: number, signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([timeout, signal]) : timeout;
}

export async function readBoundedResponseText(
  response: Response,
  maxBytes: number,
  tooLargeMessage: string,
): Promise<string> {
  const contentLengthHeader = response.headers?.get?.('content-length')?.trim();
  if (contentLengthHeader && /^\d+$/.test(contentLengthHeader)) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      await response.body?.cancel?.().catch(() => undefined);
      throw new Error(tooLargeMessage);
    }
  }

  const reader = response.body?.getReader?.();
  if (!reader) {
    const text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) throw new Error(tooLargeMessage);
    return text;
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new Error(tooLargeMessage);
      }
      chunks.push(Buffer.from(value.buffer, value.byteOffset, value.byteLength));
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, totalBytes).toString('utf8');
}
