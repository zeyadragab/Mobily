import { useState, type FormEvent } from 'react'
import { loginEmail } from '../lib/staff'
import { isConfigured, supabase } from '../lib/supabase'
import { Icon } from '../components/ui'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [info, setInfo] = useState<string | null>(null)

  async function forgot() {
    setError(null)
    setInfo(null)
    if (!email) {
      setError('اكتب البريد الإلكتروني أولاً.')
      return
    }
    setBusy(true)
    await supabase.auth.resetPasswordForEmail(loginEmail(email), { redirectTo: window.location.origin })
    setBusy(false)
    // Same message whether or not the account exists, so the form can't be used to probe emails.
    setInfo('لو الحساب موجود هيوصلك رابط لتغيير كلمة المرور على بريدك.')
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.signInWithPassword({ email: loginEmail(email), password })
    if (error) setError('البريد أو كلمة المرور غير صحيحة.')
    setBusy(false)
  }

  const field = 'w-full rounded-[14px] border border-line bg-surface px-3.5 py-3 text-base outline-none'

  return (
    <div className="relative flex min-h-screen items-center justify-center p-4">
      {/* Brand backdrop: covers the app wallpaper on this page only. */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0"
        style={{
          background:
            'radial-gradient(60rem 40rem at 85% -10%, rgba(233,208,150,0.20), transparent 60%), radial-gradient(50rem 36rem at 0% 110%, rgba(233,208,150,0.12), transparent 60%), #0b0b0d',
        }}
      />
      <img
        src="/logo.png"
        alt="Phone Store"
        className="fixed left-5 top-5 z-10 h-16 w-auto select-none sm:left-8 sm:top-7 sm:h-20"
        draggable={false}
      />
      <form
        onSubmit={submit}
        className="glass glass--thick relative z-10 w-full max-w-sm animate-rise space-y-4 rounded-[32px] p-7"
      >
        <div className="flex flex-col items-center gap-3 pb-1 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-[18px] bg-gradient-to-b from-accent/80 to-accent text-accent-fg shadow-float">
            <Icon name="shield" className="h-8 w-8" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">تسجيل الدخول</h1>
            <p className="mt-1 text-sm text-muted">ادخل بحسابك لمتابعة شغل المحل.</p>
          </div>
        </div>
        {!isConfigured && (
          <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
            لم يتم ضبط الاتصال بقاعدة البيانات (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).
          </p>
        )}
        <label className="block space-y-1">
          <span className="text-sm font-medium text-muted">البريد الإلكتروني أو اسم المستخدم</span>
          <input className={field} type="text" dir="ltr" autoComplete="username" required
            value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-medium text-muted">كلمة المرور</span>
          <input className={field} type="password" dir="ltr" autoComplete="current-password" required
            value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && (
          <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
            {error}
          </p>
        )}
        {info && (
          <p role="status" className="rounded-xl border border-line bg-surface px-3 py-2 text-sm text-muted">
            {info}
          </p>
        )}
        <button
          disabled={busy}
          className="btn-gel w-full rounded-full py-3 font-semibold active:scale-[0.98] disabled:opacity-50"
        >
          {busy ? 'جارٍ الدخول…' : 'دخول'}
        </button>
        <button type="button" onClick={forgot} disabled={busy} className="w-full text-center text-sm text-muted underline disabled:opacity-50">
          نسيت كلمة المرور؟
        </button>
      </form>
    </div>
  )
}
