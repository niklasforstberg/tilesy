import '@fontsource/chakra-petch/400.css'
import '@fontsource/chakra-petch/600.css'
import '@fontsource/chakra-petch/700.css'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import AuthGuard from './components/AuthGuard'
import Map from './pages/Map'
import './styles/global.css'

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } })

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}>
    <AuthGuard>
      <Map />
    </AuthGuard>
  </QueryClientProvider>,
)
