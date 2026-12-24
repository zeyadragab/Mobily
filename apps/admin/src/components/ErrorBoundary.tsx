import { Component, type ReactNode } from 'react'

/** A lazy page whose file was replaced by a newer deploy: the open tab asks for a file that no longer exists. A reload fixes it. */
const isStaleChunk = (m: string) => /dynamically imported module|Importing a module script failed|error loading dynamically/i.test(m)

/** Last line of defence: show a generic message plus a reference ID; details stay in the console/log only (shown on screen in dev builds). */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { ref: string | null; detail: string }> {
  state = { ref: null as string | null, detail: '' }

  static getDerivedStateFromError(error: unknown) {
    return { ref: Math.random().toString(16).slice(2, 8).toUpperCase(), detail: error instanceof Error ? `${error.name}: ${error.message}` : String(error) }
  }

  componentDidCatch(error: Error, info: { componentStack?: string | null }) {
    // Replace with a monitoring service call (e.g. Sentry) before launch. Never log passwords or personal data.
    console.error(`[ui-error ${this.state.ref}]`, error.message)
    if (import.meta.env.DEV) console.error(error, info.componentStack)
    if (isStaleChunk(error.message) && !sessionStorage.getItem('stale-reload')) {
      sessionStorage.setItem('stale-reload', '1')
      location.reload()
    }
  }

  render() {
    if (!this.state.ref) return this.props.children
    return (
      <div role="alert" className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-xl font-bold">حدث خطأ غير متوقع</p>
        <p className="text-sm text-muted">حاول تحديث الصفحة. لو تكرر الخطأ، أبلغ المسؤول واذكر الرقم المرجعي: <span className="font-mono">{this.state.ref}</span></p>
        {import.meta.env.DEV && <pre dir="ltr" className="max-w-full overflow-auto whitespace-pre-wrap rounded-lg bg-surface p-3 text-start text-xs">{this.state.detail}</pre>}
        <button className="rounded-lg bg-accent px-4 py-2 text-sm text-accent-fg" onClick={() => { sessionStorage.removeItem('stale-reload'); location.reload() }}>تحديث الصفحة</button>
      </div>
    )
  }
}
