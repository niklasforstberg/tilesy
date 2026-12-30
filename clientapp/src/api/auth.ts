import { apiFetch, setToken } from './client'

export const getSetup = () => apiFetch<{ needed: boolean }>('/api/auth/setup')

export async function enter(action: 'login' | 'register', email: string, password: string) {
  const { token } = await apiFetch<{ token: string }>(`/api/auth/${action}`, { method: 'POST', body: JSON.stringify({ email, password }) })
  setToken(token)
}
