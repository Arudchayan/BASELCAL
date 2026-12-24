// Loaded only when the owner submits the login form. No private data is bundled.
export async function unlock(username: string, password: string, signal: AbortSignal): Promise<{ config: unknown } | { error: string }> {
  const response = await fetch('/api/unlock', {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  if (signal.aborted) return { config: null };
  const data = await response.json().catch(() => ({} as { ok?: boolean; error?: string; config?: unknown }));
  if (!response.ok || !data.ok) {
    return { error: data.error || (response.status === 401 ? 'Invalid login' : 'Owner login is only available on the hosted site.') };
  }
  return { config: data.config ?? null };
}
