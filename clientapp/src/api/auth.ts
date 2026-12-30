import { apiFetch, setToken } from './client'

export const getSetup = () => apiFetch<{ needed: boolean; code: boolean }>('/api/auth/setup')

export async function enter(action: 'login' | 'register', email: string, password: string, code?: string) {
  const { token } = await apiFetch<{ token: string }>(`/api/auth/${action}`, { method: 'POST', body: JSON.stringify({ email, password, code }) })
  setToken(token)
}
