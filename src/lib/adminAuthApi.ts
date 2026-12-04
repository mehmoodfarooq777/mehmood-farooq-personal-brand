import type { User } from 'firebase/auth';

export interface AdminStatusResponse {
  authorized: boolean;
  uid?: string;
  email?: string;
  emailVerified?: boolean;
  projectId?: string;
  code?: string;
  error?: string;
  httpStatus: number;
}

export async function fetchAdminStatus(
  user: User,
  forceRefreshToken = false
): Promise<AdminStatusResponse> {
  const idToken = await user.getIdToken(forceRefreshToken);
  const response = await fetch('/api/auth/admin-status', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
      Accept: 'application/json',
    },
    cache: 'no-store',
  });

  let payload: Record<string, unknown> = {};
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    payload = {};
  }

  return {
    authorized: response.ok && payload.authorized === true,
    uid: typeof payload.uid === 'string' ? payload.uid : undefined,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    emailVerified:
      typeof payload.emailVerified === 'boolean'
        ? payload.emailVerified
        : undefined,
    projectId:
      typeof payload.projectId === 'string' ? payload.projectId : undefined,
    code: typeof payload.code === 'string' ? payload.code : undefined,
    error: typeof payload.error === 'string' ? payload.error : undefined,
    httpStatus: response.status,
  };
}
