import type {
  AdminConfig,
  AdminConfigUpdate,
  AdminUser,
  ChatDetail,
  ChatMessage,
  ChatSummary,
  SessionData,
} from '../types';

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function parseError(res: Response): Promise<string> {
  const fallback = `请求失败 (${res.status})`;
  try {
    const text = await res.text();
    if (!text) return fallback;
    const data = JSON.parse(text) as { error?: string | { message?: string }; message?: string };
    if (typeof data.error === 'string' && data.error) return data.error;
    if (data.error && typeof data.error === 'object' && data.error.message) return data.error.message;
    if (typeof data.message === 'string' && data.message) return data.message;
    return text.slice(0, 200);
  } catch {
    return fallback;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    credentials: 'same-origin',
    ...init,
    headers,
  });

  if (res.status===401 && url!=='/api/login') window.dispatchEvent(new Event('session-expired'));
  if (!res.ok) {
    throw new ApiError(await parseError(res), res.status);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

export function getSession(): Promise<SessionData> {
  return requestJson<SessionData>('/api/session', { method: 'GET' });
}

export function setupAdmin(payload: {
  username: string;
  password: string;
  setupToken: string;
  siteName: string;
}): Promise<SessionData> {
  return requestJson<SessionData>('/api/setup', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function login(payload: { username: string; password: string }): Promise<SessionData> {
  return requestJson<SessionData>('/api/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function register(payload: { username: string; password: string }): Promise<SessionData> {
  return requestJson<SessionData>('/api/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function logout(): Promise<void> {
  return requestJson<void>('/api/logout', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function getAdminConfig(): Promise<AdminConfig> {
  return requestJson<AdminConfig>('/api/admin/config', { method: 'GET' });
}

export function updateAdminConfig(payload: AdminConfigUpdate): Promise<AdminConfig> {
  return requestJson<AdminConfig>('/api/admin/config', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function testAdminConnection(payload: AdminConfigUpdate): Promise<{ models: string[] }> {
  return requestJson<{ models: string[] }>('/api/admin/test', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function getAdminUsers(): Promise<AdminUser[]> {
  return requestJson<AdminUser[]>('/api/admin/users', { method: 'GET' });
}

export function patchAdminUser(
  id: string | number,
  payload: { disabled?: boolean; quota?: number },
): Promise<AdminUser> {
  return requestJson<AdminUser>(`/api/admin/users/${encodeURIComponent(String(id))}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function listChats(): Promise<ChatSummary[]> {
  return requestJson<ChatSummary[]>('/api/chats', { method: 'GET' });
}

export function getChat(id: string): Promise<ChatDetail> {
  return requestJson<ChatDetail>(`/api/chats/${encodeURIComponent(id)}`, { method: 'GET' });
}

export function saveChat(
  id: string,
  payload: { title: string; messages: ChatMessage[] },
): Promise<ChatDetail | ChatSummary | void> {
  return requestJson<ChatDetail | ChatSummary | void>(`/api/chats/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function renameChat(id:string, title:string) {
  return requestJson<ChatSummary>(`/api/chats/${encodeURIComponent(id)}`, {
    method:'PATCH', body:JSON.stringify({title})
  });
}

export function deleteChat(id: string): Promise<void> {
  return requestJson<void>(`/api/chats/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function createUser(username: string, password: string) {
  return requestJson<{id:number}>('/api/admin/users', {
    method:'POST', body:JSON.stringify({username,password})
  });
}

export function changePassword(id: AdminUser['id'], password: string, currentPassword?: string) {
  return requestJson<void>(`/api/admin/users/${id}/password`, {
    method:'PUT', body:JSON.stringify({password,currentPassword})
  });
}

export function deleteUser(id: AdminUser['id']) {
  return requestJson<void>(`/api/admin/users/${id}`, {method:'DELETE'});
}
