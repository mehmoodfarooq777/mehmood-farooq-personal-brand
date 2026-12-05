/**
 * Pure URL versioning utilities for cache-safe image replacement.
 * Data URLs, blob URLs, and empty strings are returned untouched.
 */

export function isNonVersionableImageUrl(url: string): boolean {
  const trimmed = (url || '').trim();
  return (
    !trimmed ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  );
}

export function appendImageVersion(
  url: string,
  version: string | number = Date.now()
): string {
  const trimmed = (url || '').trim();
  if (isNonVersionableImageUrl(trimmed)) {
    return trimmed;
  }

  const versionStr = String(version).trim();
  if (!versionStr) return trimmed;

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      parsed.searchParams.set('v', versionStr);
      return parsed.toString();
    } catch {
      return trimmed;
    }
  }

  if (trimmed.startsWith('/')) {
    try {
      const parsed = new URL(trimmed, 'https://placeholder.local');
      parsed.searchParams.set('v', versionStr);
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    } catch {
      return trimmed;
    }
  }

  return trimmed;
}

export function stripImageVersion(url: string): string {
  const trimmed = (url || '').trim();
  if (isNonVersionableImageUrl(trimmed)) {
    return trimmed;
  }

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      parsed.searchParams.delete('v');
      return parsed.toString();
    } catch {
      return trimmed;
    }
  }

  if (trimmed.startsWith('/')) {
    try {
      const parsed = new URL(trimmed, 'https://placeholder.local');
      parsed.searchParams.delete('v');
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    } catch {
      return trimmed;
    }
  }

  return trimmed;
}

export function isSameAssetUrl(a: string, b: string): boolean {
  const cleanA = stripImageVersion(a);
  const cleanB = stripImageVersion(b);
  if (!cleanA || !cleanB) return false;
  return cleanA === cleanB;
}
