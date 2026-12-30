const TOKEN_KEY = 'tilesy_token'

export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const setToken = (token: string) => localStorage.setItem(TOKEN_KEY, token)
export const clearToken = () => localStorage.removeItem(TOKEN_KEY)

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken()
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`

  const response = await fetch(path, { ...init, headers })
  if (response.status === 401) {
    clearToken()
    location.reload()
    throw new Error('Du är utloggad.')
  }
  if (!response.ok) {
    const text = await response.text()
    let message: unknown = text
    try {
      message = JSON.parse(text)
    } catch {
      // Vanlig text.
    }
    throw new Error(typeof message === 'string' && message && !message.startsWith('<') ? message : `Servern svarade ${response.status}.`)
  }
  return response.status === 204 ? (undefined as T) : response.json()
}
