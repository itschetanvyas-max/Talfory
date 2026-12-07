import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { BarChart3, ShieldCheck } from 'lucide-react';
import { Button, Field, Input, Select } from '@/components/ui';
import { useData } from '@/app/DataContext';
import type { OrgRole } from '@/data/types';
import { ROLE_DESCRIPTION, ROLE_LABEL } from '@/lib/permissions';

const signInSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
});
// Mirrors the Supabase Auth password policy (Authentication → Policies).
const signUpSchema = signInSchema.extend({
  password: z
    .string()
    .min(12, 'Use at least 12 characters')
    .regex(/[a-z]/, 'Include a lower-case letter')
    .regex(/[A-Z]/, 'Include an upper-case letter')
    .regex(/[0-9]/, 'Include a number'),
  fullName: z.string().trim().min(2, 'Enter your name'),
  organisationName: z.string().trim().min(2, 'Enter your organisation name'),
});
type SignUpValues = z.infer<typeof signUpSchema>;

export function LoginPage() {
  const { session, signIn, provider } = useData();
  const navigate = useNavigate();
  const location = useLocation();
  // Only return to an in-app path (never an external or protocol-relative URL).
  const requested = (location.state as { from?: string } | null)?.from;
  const from = requested && requested.startsWith('/') && !requested.startsWith('//') ? requested : '/';
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [demoRole, setDemoRole] = useState<OrgRole>('owner');
  const [busy, setBusy] = useState(false);

  const form = useForm<SignUpValues>({
    resolver: zodResolver(mode === 'signup' ? signUpSchema : (signInSchema as unknown as typeof signUpSchema)),
    defaultValues: { email: '', password: '', fullName: '', organisationName: '' },
  });

  if (session) return <Navigate to={from} replace />;

  const onSubmit = form.handleSubmit(async (v) => {
    setError(null);
    setInfo(null);
    try {
      if (mode === 'signup' && provider.signUp) {
        const r = await provider.signUp({ email: v.email, password: v.password, fullName: v.fullName, organisationName: v.organisationName });
        if (r.needsConfirmation) {
          setInfo('Check your email to confirm your account, then sign in.');
          setMode('signin');
          return;
        }
      }
      await signIn({ email: v.email, password: v.password });
      navigate(from, { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign-in failed');
    }
  });

  const enterDemo = async () => {
    setBusy(true);
    setError(null);
    try {
      await signIn({ email: '', password: '', demoRole });
      navigate(from, { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open the demo workspace');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_520px]">
      <div className="hidden flex-col justify-between bg-nav p-10 text-nav-ink lg:flex">
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 items-center justify-center rounded-md bg-white/10"><BarChart3 className="size-4 text-white" /></div>
          <span className="text-sm font-semibold text-white">Predictive Talent Intelligence</span>
        </div>
        <div className="max-w-lg">
          <h1 className="text-3xl font-semibold tracking-tight text-white">Anticipate talent availability before the market does.</h1>
          <p className="mt-4 text-[15px] leading-relaxed text-nav-ink/80">
            Company events, workforce signals and career patterns combined into explainable, probabilistic mobility estimates — with the evidence behind every one.
          </p>
        </div>
        <p className="flex items-center gap-2 text-xs text-nav-ink/60">
          <ShieldCheck className="size-4" /> Estimates are probabilistic and never used to make automated employment decisions.
        </p>
      </div>

      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <h2 className="text-xl font-semibold tracking-tight">{mode === 'signin' ? 'Sign in' : 'Create your workspace'}</h2>

          {provider.mode === 'demo' ? (
            <div className="mt-6 space-y-4">
              <div className="rounded-lg border border-warn/40 bg-warn-soft p-3 text-[12px] text-warn-ink">
                <strong>Demo mode.</strong> No database is connected yet, so the app runs on synthetic, fictional data in your browser. Real sign-in turns on automatically once Supabase is configured.
              </div>
              <Field label="View the demo as" htmlFor="demo-role" hint={ROLE_DESCRIPTION[demoRole]}>
                <Select id="demo-role" value={demoRole} onChange={(e) => setDemoRole(e.target.value as OrgRole)}>
                  {(['owner', 'admin', 'recruiter', 'viewer'] as OrgRole[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                </Select>
              </Field>
              <Button variant="primary" className="w-full" onClick={enterDemo} loading={busy}>Enter demo workspace</Button>
              {error && <p role="alert" className="text-xs text-bad-ink">{error}</p>}
            </div>
          ) : (
            <form className="mt-6 space-y-3" onSubmit={onSubmit} noValidate>
              {mode === 'signup' && (
                <>
                  <Field label="Full name" htmlFor="fullName" error={form.formState.errors.fullName?.message}><Input id="fullName" {...form.register('fullName')} /></Field>
                  <Field label="Organisation" htmlFor="organisationName" error={form.formState.errors.organisationName?.message}><Input id="organisationName" {...form.register('organisationName')} /></Field>
                </>
              )}
              <Field label="Work email" htmlFor="email" error={form.formState.errors.email?.message}><Input id="email" type="email" autoComplete="email" {...form.register('email')} /></Field>
              <Field label="Password" htmlFor="password" error={form.formState.errors.password?.message}><Input id="password" type="password" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} {...form.register('password')} /></Field>
              {error && <p role="alert" className="text-xs text-bad-ink">{error}</p>}
              {info && <p className="text-xs text-good-ink">{info}</p>}
              <Button type="submit" variant="primary" className="w-full" loading={form.formState.isSubmitting}>{mode === 'signin' ? 'Sign in' : 'Create account'}</Button>
              <p className="text-center text-xs text-ink-3">
                {mode === 'signin' ? 'New to the platform?' : 'Already have an account?'}{' '}
                <button type="button" className="text-brand hover:underline" onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(null); }}>
                  {mode === 'signin' ? 'Create a workspace' : 'Sign in'}
                </button>
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
