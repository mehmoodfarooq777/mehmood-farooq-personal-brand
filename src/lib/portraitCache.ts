import { isObsoletePortraitUrl, type LiveSiteContent } from '../data/siteConfig.ts';

export const PORTRAIT_CACHE_KEY = 'mf_portrait_cache_v2';

export interface CachedPortraitData {
  heroPortraitUrl?: string;
  heroPortraitAlt?: string;
}

export function readCachedPortraitPrefs(
  storage: Pick<Storage, 'getItem'> | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : undefined
): CachedPortraitData {
  if (!storage) return {};
  try {
    const raw = storage.getItem(PORTRAIT_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as CachedPortraitData;
    if (
      typeof parsed.heroPortraitUrl !== 'string' ||
      !parsed.heroPortraitUrl.trim() ||
      isObsoletePortraitUrl(parsed.heroPortraitUrl)
    ) {
      return {};
    }
    return {
      heroPortraitUrl: parsed.heroPortraitUrl,
      heroPortraitAlt:
        typeof parsed.heroPortraitAlt === 'string' && parsed.heroPortraitAlt.trim()
          ? parsed.heroPortraitAlt
          : undefined,
    };
  } catch {
    return {};
  }
}

export function writeCachedPortraitPrefs(
  content: Pick<LiveSiteContent, 'heroPortraitUrl' | 'heroPortraitAlt'>,
  storage: Pick<Storage, 'setItem' | 'removeItem'> | undefined = typeof window !==
  'undefined'
    ? window.localStorage
    : undefined
) {
  if (!storage) return;
  try {
    if (
      !content.heroPortraitUrl ||
      !content.heroPortraitUrl.trim() ||
      isObsoletePortraitUrl(content.heroPortraitUrl)
    ) {
      storage.removeItem(PORTRAIT_CACHE_KEY);
      return;
    }
    storage.setItem(
      PORTRAIT_CACHE_KEY,
      JSON.stringify({
        heroPortraitUrl: content.heroPortraitUrl,
        heroPortraitAlt: content.heroPortraitAlt,
      })
    );
  } catch {
    // Ignore storage errors (e.g. quota exceeded on large data URLs)
  }
}
