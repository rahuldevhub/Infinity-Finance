import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Building2, Check, Eye, EyeOff, FileText, LockKeyhole, Mail, ShieldCheck } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { Button } from '../components/ui/Button';

export function Login() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError('');
    setLoading(true);
    try {
      const { error } = await signIn(email, password);
      if (error) setError('Invalid email or password. Please try again.');
      else navigate('/');
    } catch {
      setError('Unable to sign in right now. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }

  const inputClass = 'h-[52px] sm:h-12 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-4 text-base sm:text-sm text-slate-900 outline-none transition-shadow placeholder:text-slate-400 focus:border-slate-400 focus:ring-4 focus:ring-slate-100 disabled:bg-slate-50 disabled:text-slate-500';

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#f4f5f7] p-4 sm:p-8 lg:p-12 max-sm:block max-sm:p-0 max-sm:pb-[max(24px,env(safe-area-inset-bottom))]">
      <div className="grid w-full max-w-[1120px] overflow-hidden rounded-[28px] border border-white bg-white shadow-[0_24px_80px_-32px_rgba(15,23,42,0.25)] lg:grid-cols-[1.05fr_1fr] max-sm:overflow-visible max-sm:rounded-none max-sm:border-0 max-sm:bg-transparent max-sm:shadow-none">
        <section aria-label="Infinity Enterprises" className="relative isolate flex flex-col overflow-hidden bg-[#111c2e] px-6 py-6 text-white sm:px-10 sm:py-8 lg:min-h-[650px] lg:p-12 max-sm:rounded-b-[32px] max-sm:px-7 max-sm:pb-16 max-sm:pt-[max(32px,env(safe-area-inset-top))]">
          <div aria-hidden="true" className="pointer-events-none absolute -right-40 -top-40 -z-10 h-[480px] w-[480px] rounded-full border border-white/5 bg-[radial-gradient(circle,rgba(116,153,170,0.15),transparent_70%)]" />
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5"><Building2 size={23} strokeWidth={1.7} aria-hidden="true" /></span>
            <div><p className="text-sm font-semibold tracking-[-0.01em]">Infinity Enterprises</p><p className="mt-0.5 text-xs text-slate-400">Accounting OS</p></div>
          </div>

          <p className="mt-5 text-sm text-slate-400 sm:hidden">A clearer view of your business.</p>

          <div className="hidden py-16 lg:block">
            <span className="mb-6 inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.2em] text-slate-400"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300" /> Your financial workspace</span>
            <h1 className="text-[52px] font-semibold leading-[1.12] tracking-[-0.045em]">Your business.<br /><span className="text-[#b7d7cb]">In balance.</span></h1>
            <p className="mt-6 max-w-[320px] text-[15px] leading-7 text-slate-400">Bring your invoices, payments and cash flow together. Keep a clear view of what matters.</p>
          </div>

          <div className="mt-auto hidden border-t border-white/10 pt-7 lg:block">
            <div className="flex items-center gap-3 text-sm text-slate-300"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/5"><FileText size={16} aria-hidden="true" /></span><span>From your first invoice to the final payment.</span></div>
            <div className="mt-5 flex items-center gap-2 text-xs text-slate-400"><Check size={14} className="text-[#b7d7cb]" aria-hidden="true" /><span>One workspace. Everything accounted for.</span></div>
          </div>
        </section>

        <section aria-labelledby="login-title" className="flex flex-col justify-center px-6 py-10 sm:px-12 sm:py-14 lg:px-14 max-sm:relative max-sm:z-10 max-sm:mx-4 max-sm:-mt-8 max-sm:rounded-[24px] max-sm:border max-sm:border-slate-100 max-sm:bg-white max-sm:py-8 max-sm:shadow-[0_16px_48px_-24px_rgba(15,23,42,0.28)]">
          <div className="mx-auto w-full max-w-[360px]">
            <div className="mb-9 max-sm:mb-7">
              <p className="mb-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400 max-sm:hidden">Account access</p>
              <h2 id="login-title" className="text-[30px] font-semibold leading-tight tracking-[-0.035em] text-slate-900">Welcome back</h2>
              <p className="mt-3 text-sm leading-6 text-slate-500 max-sm:mt-2">Sign in to your accounting workspace.</p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5" aria-busy={loading}>
              <div>
                <label htmlFor="login-email" className="mb-2 block text-[13px] font-medium text-slate-700">Email address</label>
                <div className="relative">
                  <Mail size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                  <input id="login-email" name="email" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" required inputMode="email" enterKeyHint="next" autoComplete="username" autoCapitalize="none" spellCheck={false} disabled={loading} aria-describedby={error ? 'login-error' : undefined} className={inputClass} />
                </div>
              </div>
              <div>
                <label htmlFor="login-password" className="mb-2 block text-[13px] font-medium text-slate-700">Password</label>
                <div className="relative">
                  <LockKeyhole size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                  <input id="login-password" name="password" type={showPassword ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password" required enterKeyHint="go" autoComplete="current-password" disabled={loading} aria-describedby={error ? 'login-error' : undefined} className={`${inputClass} pr-12`} />
                  <button type="button" onClick={() => setShowPassword(value => !value)} disabled={loading} aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} aria-controls="login-password" className="absolute right-1.5 top-1/2 flex h-11 w-11 sm:h-10 sm:w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-50 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 disabled:opacity-50">{showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}</button>
                </div>
              </div>

              {error && <div id="login-error" role="alert" className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm leading-5 text-red-700">{error}</div>}

              <Button type="submit" className="mt-2 h-[52px] sm:h-12 w-full rounded-xl text-sm shadow-sm" loading={loading}>
                {loading ? 'Signing in…' : 'Sign in'}{!loading && <ArrowRight size={16} aria-hidden="true" />}
              </Button>
            </form>

            <div className="mt-9 flex items-center justify-center gap-2 border-t border-slate-100 pt-6 text-center text-[11px] leading-5 text-slate-400 max-sm:mt-7 max-sm:pt-5"><ShieldCheck size={14} className="shrink-0" aria-hidden="true" /><span>Private workspace · Authorized access only</span></div>
          </div>
        </section>
      </div>
    </main>
  );
}
