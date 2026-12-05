export function extractFirestoreTimestampMs(raw: unknown): number | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as {
    toMillis?: () => number;
    toDate?: () => Date;
    seconds?: number;
    nanoseconds?: number;
  };
  if (typeof candidate.toMillis === 'function') {
    const ms = candidate.toMillis();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof candidate.toDate === 'function') {
    const ms = candidate.toDate().getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof candidate.seconds === 'number' && Number.isFinite(candidate.seconds)) {
    const nanos =
      typeof candidate.nanoseconds === 'number' && Number.isFinite(candidate.nanoseconds)
        ? candidate.nanoseconds
        : 0;
    return candidate.seconds * 1000 + Math.floor(nanos / 1_000_000);
  }
  return null;
}

export interface SnapshotAcceptanceInput {
  fromCache: boolean;
  hasServerSync: boolean;
  incomingUpdatedAtMs: number | null;
  currentUpdatedAtMs: number | null;
  graceWindowExpired?: boolean;
}

/**
 * Guards against stale Firestore cache or out-of-order snapshots overwriting newer
 * server data (which caused older profile photos to flash or reappear temporarily).
 */
export function shouldAcceptSiteConfigSnapshot({
  fromCache,
  hasServerSync,
  incomingUpdatedAtMs,
  currentUpdatedAtMs,
  graceWindowExpired = false,
}: SnapshotAcceptanceInput): boolean {
  if (
    currentUpdatedAtMs !== null &&
    incomingUpdatedAtMs !== null &&
    incomingUpdatedAtMs < currentUpdatedAtMs
  ) {
    return false;
  }

  if (fromCache) {
    if (hasServerSync) {
      return false;
    }
    return graceWindowExpired;
  }

  return true;
}
