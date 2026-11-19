import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './index.css'
import App from './App'
import { AuthProvider } from './auth/AuthProvider'
import ErrorBoundary from './components/ErrorBoundary'

// Browser validation tooltips follow the browser language (English on many PCs). Show Arabic instead.
document.addEventListener('invalid', (e) => {
  const el = e.target as HTMLInputElement
  const v = el.validity
  el.setCustomValidity(
    v.valueMissing ? 'من فضلك املأ هذا الحقل.'
      : v.typeMismatch ? 'القيمة المكتوبة غير صحيحة.'
        : v.patternMismatch ? 'الصيغة غير صحيحة.'
          : v.tooShort ? 'القيمة أقصر من المطلوب.'
            : v.rangeUnderflow || v.rangeOverflow ? 'القيمة خارج الحد المسموح.'
              : '',
  )
}, true)
document.addEventListener('input', (e) => (e.target as HTMLInputElement).setCustomValidity?.(''), true)

const qc = new QueryClient({
  defaultOptions: { queries: { staleTime: 15_000, retry: 1 } },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={qc}>
        <AuthProvider>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>,
)
