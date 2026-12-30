import { useState, type ReactNode } from 'react'
import { getToken } from '../api/client'
import Landing from '../pages/Landing'

export default function AuthGuard({ children }: { children: ReactNode }) {
  const [inside, setInside] = useState(getToken() !== null)
  return inside ? children : <Landing onEnter={() => setInside(true)} />
}
