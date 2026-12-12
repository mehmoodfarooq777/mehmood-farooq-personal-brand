import { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDocFromServer,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  DEFAULT_BLOG_POSTS,
  DEFAULT_LIVE_CONTENT,
  normalizeSiteConfig,
  SITE_CONFIG,
  type BlogPost,
  type JourneyStage,
  type LiveSiteContent,
  type PrincipleItem,
} from '../data/siteConfig';
import { db } from '../lib/firebase';
import { applyClientSeo, resolveRouteSeo } from '../lib/seo';
import {
  extractFirestoreTimestampMs,
  shouldAcceptSiteConfigSnapshot,
  type SnapshotAcceptanceInput,
} from '../lib/siteConfigSnapshot';

import {
  PORTRAIT_CACHE_KEY,
  readCachedPortraitPrefs,
  writeCachedPortraitPrefs,
} from '../lib/portraitCache';

export {
  extractFirestoreTimestampMs,
  PORTRAIT_CACHE_KEY,
  readCachedPortraitPrefs,
  shouldAcceptSiteConfigSnapshot,
  writeCachedPortraitPrefs,
  type SnapshotAcceptanceInput,
};

const WELCOME_CACHE_KEY = 'mf_welcome_prefs_v1';
const INITIAL_SERVER_GRACE_MS = 2500;
const VISIBILITY_RESYNC_MIN_INTERVAL_MS = 2000;

function readCachedWelcomePrefs(): Partial<LiveSiteContent> {
  try {
    const raw = window.localStorage.getItem(WELCOME_CACHE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<LiveSiteContent>;
  } catch {
    return {};
  }
}

function writeCachedWelcomePrefs(content: LiveSiteContent) {
  try {
    window.localStorage.setItem(
      WELCOME_CACHE_KEY,
      JSON.stringify({
        welcomeEnabled: content.welcomeEnabled,
        welcomeName: content.welcomeName,
        welcomeTagline: content.welcomeTagline,
        welcomeDurationMs: content.welcomeDurationMs,
        welcomeBgColor: content.welcomeBgColor,
        welcomeStyle: content.welcomeStyle,
      })
    );
  } catch {
    // Ignore storage errors
  }
}

export function applyDynamicSeoMetadata(
  content: LiveSiteContent,
  pathname = '/',
  blogPosts: BlogPost[] = DEFAULT_BLOG_POSTS
) {
  if (typeof window === 'undefined') return;
  const resolved = resolveRouteSeo(
    pathname,
    content,
    blogPosts,
    window.location.origin
  );
  applyClientSeo(resolved, content);
}

interface PublicSiteState {
  content: LiveSiteContent;
  journeyStages: JourneyStage[];
  principles: PrincipleItem[];
  blogPosts: BlogPost[];
  loading: boolean;
  portraitReady: boolean;
  hasPublishedConfig: boolean;
  lastSyncedAt: number | null;
}

export function useSiteContent() {
  const [state, setState] = useState<PublicSiteState>(() => {
    const cachedPortrait = readCachedPortraitPrefs();
    return {
      content: {
        ...DEFAULT_LIVE_CONTENT,
        ...readCachedWelcomePrefs(),
        ...cachedPortrait,
      },
      journeyStages: SITE_CONFIG.journey.stages,
      principles: SITE_CONFIG.principles.items,
      blogPosts: DEFAULT_BLOG_POSTS,
      loading: true,
      portraitReady: Boolean(cachedPortrait.heroPortraitUrl),
      hasPublishedConfig: false,
      lastSyncedAt: null,
    };
  });

  useEffect(() => {
    let active = true;
    let hasServerSync = false;
    let graceWindowExpired = false;
    let currentUpdatedAtMs: number | null = null;
    let lastServerFetchAt = 0;

    const publicConfigRef = doc(db, 'siteConfig', 'public');

    const applyConfigSnapshot = (
      rawData: Record<string, unknown> | undefined,
      exists: boolean,
      fromCache: boolean
    ) => {
      if (!active) return;
      const incomingUpdatedAtMs = extractFirestoreTimestampMs(rawData?.updatedAt);
      if (
        !shouldAcceptSiteConfigSnapshot({
          fromCache,
          hasServerSync,
          incomingUpdatedAtMs,
          currentUpdatedAtMs,
          graceWindowExpired,
        })
      ) {
        return;
      }

      if (!fromCache) {
        hasServerSync = true;
      }
      if (incomingUpdatedAtMs !== null) {
        currentUpdatedAtMs = incomingUpdatedAtMs;
      }

      const nextContent = exists
        ? normalizeSiteConfig(rawData)
        : DEFAULT_LIVE_CONTENT;
      writeCachedWelcomePrefs(nextContent);
      writeCachedPortraitPrefs(nextContent);
      setState((prev) => ({
        ...prev,
        content: nextContent,
        hasPublishedConfig: exists,
        loading: false,
        portraitReady: true,
        lastSyncedAt: Date.now(),
      }));
    };

    const syncConfigFromServer = (force = false) => {
      const now = Date.now();
      if (!force && now - lastServerFetchAt < VISIBILITY_RESYNC_MIN_INTERVAL_MS) {
        return;
      }
      lastServerFetchAt = now;

      void getDocFromServer(publicConfigRef)
        .then((snap) => {
          applyConfigSnapshot(
            snap.data() as Record<string, unknown> | undefined,
            snap.exists(),
            false
          );
        })
        .catch(() => {
          // If server fetch fails offline, release loading lock once grace window ends
          if (active && !hasServerSync) {
            graceWindowExpired = true;
            setState((prev) =>
              prev.loading || !prev.portraitReady
                ? { ...prev, loading: false, portraitReady: true }
                : prev
            );
          }
        });
    };

    // If initial server check takes longer than grace window on slow networks, unlock UI cleanly
    const graceTimer = window.setTimeout(() => {
      graceWindowExpired = true;
      if (active && !hasServerSync) {
        setState((prev) =>
          prev.loading || !prev.portraitReady
            ? { ...prev, loading: false, portraitReady: true }
            : prev
        );
      }
    }, INITIAL_SERVER_GRACE_MS);

    // Authoritative initial server fetch
    syncConfigFromServer(true);

    // Re-verify latest published document when tab regains visibility or device reconnects
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncConfigFromServer(false);
      }
    };
    const handleWindowFocus = () => {
      syncConfigFromServer(false);
    };
    const handleOnline = () => {
      syncConfigFromServer(true);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('online', handleOnline);

    // 1. Live published site configuration listener (ignores stale local cache once synced)
    const unsubConfig = onSnapshot(
      publicConfigRef,
      (configSnap) => {
        applyConfigSnapshot(
          configSnap.data() as Record<string, unknown> | undefined,
          configSnap.exists(),
          configSnap.metadata.fromCache
        );
      },
      (err) => {
        console.warn('Public siteConfig listener fell back to defaults:', err);
        if (active) {
          setState((prev) => ({ ...prev, loading: false, portraitReady: true }));
        }
      }
    );

    // 2. Live published journey stages listener
    const unsubStages = onSnapshot(
      query(collection(db, 'journeyStages'), where('isPublished', '==', true)),
      (stagesSnap) => {
        if (!active) return;
        const nextStages: JourneyStage[] = stagesSnap.empty
          ? SITE_CONFIG.journey.stages
          : stagesSnap.docs
              .map((d) => {
                const raw = d.data() as Partial<JourneyStage>;
                return {
                  id: d.id,
                  step: raw.step ?? '01',
                  order: raw.order ?? 1,
                  dateLabel: raw.dateLabel ?? '',
                  title: raw.title ?? '',
                  description: raw.description ?? '',
                  imageUrl: raw.imageUrl ?? '',
                  isPublished: raw.isPublished ?? true,
                };
              })
              .sort((a, b) => a.order - b.order);

        setState((prev) => ({
          ...prev,
          journeyStages: nextStages,
          lastSyncedAt: Date.now(),
        }));
      },
      (err) => {
        console.warn('Journey stages listener fell back to defaults:', err);
      }
    );

    // 3. Live published executive principles listener
    const unsubPrinciples = onSnapshot(
      query(collection(db, 'principles'), where('isPublished', '==', true)),
      (principlesSnap) => {
        if (!active) return;
        const nextPrinciples: PrincipleItem[] = principlesSnap.empty
          ? SITE_CONFIG.principles.items
          : principlesSnap.docs
              .map((d) => ({
                ...(d.data() as Omit<PrincipleItem, 'id'>),
                id: d.id,
              }))
              .sort((a, b) => a.order - b.order);

        setState((prev) => ({
          ...prev,
          principles: nextPrinciples,
          lastSyncedAt: Date.now(),
        }));
      },
      (err) => {
        console.warn('Principles listener fell back to defaults:', err);
      }
    );

    // 4. Live published blog articles listener
    const unsubBlogs = onSnapshot(
      query(collection(db, 'blogPosts'), where('isPublished', '==', true)),
      (blogSnap) => {
        if (!active) return;
        const nextPosts: BlogPost[] = blogSnap.empty
          ? DEFAULT_BLOG_POSTS
          : blogSnap.docs
              .map((d) => ({
                ...(d.data() as Omit<BlogPost, 'id'>),
                id: d.id,
              }))
              .sort((a, b) =>
                (b.publishedDate || '').localeCompare(a.publishedDate || '')
              );

        setState((prev) => ({
          ...prev,
          blogPosts: nextPosts,
          lastSyncedAt: Date.now(),
        }));
      },
      (err) => {
        console.warn('Blog posts listener fell back to defaults:', err);
      }
    );

    return () => {
      active = false;
      window.clearTimeout(graceTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('online', handleOnline);
      unsubConfig();
      unsubStages();
      unsubPrinciples();
      unsubBlogs();
    };
  }, []);

  return state;
}
