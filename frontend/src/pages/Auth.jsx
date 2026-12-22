import { useState } from 'react';
import { Navigate, Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Mail, Lock, User, Phone, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useAuth, homeFor, canVisit, ROLE_HOME } from '../store/auth';
import { useCart } from '../store/cart';
import { errMsg, api } from '../services/api';
import { toast } from '../store/ui';
import { Toaster } from '../components/ui';
import { Logo } from '../layouts/StoreLayout';

function AuthShell({ title, subtitle, children }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden relative lg:block">
        <img src="https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=1200&q=85" alt="Food" className="h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink-900 via-ink-900/50 to-ink-900/20" />
        <div className="absolute bottom-10 left-10 right-10">
          <h2 className="font-display text-3xl font-extrabold">Deliciousness, delivered.</h2>
          <p className="mt-2 text-neutral-300">Join thousands ordering their favourite meals from Foodie Pro.</p>
        </div>
      </div>
      <div className="flex flex-col justify-center px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-md">
          <Logo />
          <h1 className="mt-8 font-display text-3xl font-bold">{title}</h1>
          <p className="mt-2 text-sm text-neutral-400">{subtitle}</p>
          <div className="mt-8">{children}</div>
        </div>
      </div>
      {/* Auth pages sit outside StoreLayout/AdminLayout, so they need their own
          toaster — otherwise a failed sign-in shows no feedback at all. */}
      <Toaster />
    </div>
  );
}

function Field({ icon: Icon, error, children }) {
  return (
    <div>
      <div className="relative">
        <Icon size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500" />
        {children}
      </div>
      {error && <p className="mt-1 text-xs text-red-400">{error.message}</p>}
    </div>
  );
}

function routeAfterLogin(user, navigate, from) {
  // Return the user to the page they originally asked for (e.g. /admin/orders),
  // but only when that page belongs to their role. Otherwise send them to their
  // role home, which prevents bouncing to a guard that would redirect again.
  if (canVisit(user, from)) return navigate(from, { replace: true });
  navigate(homeFor(user), { replace: true });
}

export function Login() {
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuth((s) => s.user);
  const hydrating = useAuth((s) => s.hydrating);
  const login = useAuth((s) => s.login);
  // Trim before validating: Edge (and phone keyboards) routinely add a trailing
  // space that made a correct email fail validation or lookup.
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(
      z.object({
        email: z.string().trim().email('Valid email required'),
        password: z.string().min(1, 'Password required'),
      }),
    ),
  });
  const from = location.state?.from;

  // Already signed in: don't sit on the login form, go straight to the target.
  if (!hydrating && user) return <Navigate to={canVisit(user, from) ? from : homeFor(user)} replace />;

  const onSubmit = async (v) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const signedIn = await login(v.email.trim(), v.password);
      toast.success(`Welcome back, ${signedIn.name.split(' ')[0]}!`);
      // Navigation happens only after the store holds the session, so Protected
      // gates see the authenticated user on the very first render.
      routeAfterLogin(signedIn, navigate, from);
    } catch (e) {
      const message = errMsg(e);
      setError(message);
      toast.error(message);
    } finally { setBusy(false); }
  };

  const pending = busy || isSubmitting;

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to continue ordering your favourites.">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <Field icon={Mail} error={errors.email}>
          <input {...register('email')} placeholder="Email address" className="input pl-10" autoComplete="email" />
        </Field>
        <Field icon={Lock} error={errors.password}>
          <input {...register('password')} type={show ? 'text' : 'password'} placeholder="Password" className="input pl-10 pr-10" autoComplete="current-password" />
          <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white" aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
        </Field>
        {/* Announced in-page as well as toasted, so the failure is never silent. */}
        {error && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
        <div className="flex justify-end"><Link to="/forgot-password" className="text-xs text-brand-400 hover:text-brand-300">Forgot password?</Link></div>
        <button disabled={pending} className="btn-primary w-full py-3">{pending ? 'Signing in…' : 'Sign in'} <ArrowRight size={16} /></button>
      </form>
      <p className="mt-6 text-center text-sm text-neutral-400">New here? <Link to="/register" className="font-semibold text-brand-400 hover:text-brand-300">Create an account</Link></p>
      <div className="mt-8 rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs text-neutral-500">
        <p className="mb-1 font-semibold text-neutral-400">Demo accounts — development only (password: <code className="text-brand-400">Foodie@2026Secure</code>)</p>
        <p>Customer: customer@gmail.com · Owner: owner@foodiepro.com · Admin: manager@foodiepro.com</p>
        <p>Cashier: cashier@foodiepro.com · Kitchen: kitchen@foodiepro.com · Delivery: delivery@foodiepro.com</p>
        <p>Super admin: admin@foodiepro.com</p>
      </div>
    </AuthShell>
  );
}

export function Register() {
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const registerUser = useAuth((s) => s.register);
  const loadCart = useCart((s) => s.load);
  const schema = z.object({
    name: z.string().min(2, 'Name required'),
    email: z.string().email('Valid email required'),
    phone: z.string().regex(/^\+?\d{9,15}$/, 'Valid phone like 0712345678'),
    password: z.string().min(8, 'At least 8 characters'),
  });
  const { register, handleSubmit, formState: { errors } } = useForm({ resolver: zodResolver(schema) });

  const onSubmit = async (v) => {
    setBusy(true);
    try {
      await registerUser(v);
      await loadCart();
      toast.success('Account created. Welcome to Foodie Pro!');
      navigate('/');
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <AuthShell title="Create your account" subtitle="Order faster, track deliveries and earn rewards.">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <Field icon={User} error={errors.name}><input {...register('name')} placeholder="Full name" className="input pl-10" /></Field>
        <Field icon={Mail} error={errors.email}><input {...register('email')} placeholder="Email address" className="input pl-10" autoComplete="email" /></Field>
        <Field icon={Phone} error={errors.phone}><input {...register('phone')} placeholder="Phone number (07XXXXXXXX)" className="input pl-10" /></Field>
        <Field icon={Lock} error={errors.password}>
          <input {...register('password')} type={show ? 'text' : 'password'} placeholder="Password (min 8 chars)" className="input pl-10 pr-10" />
          <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white">{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
        </Field>
        <button disabled={busy} className="btn-primary w-full py-3">{busy ? 'Creating…' : 'Create account'} <ArrowRight size={16} /></button>
      </form>
      <p className="mt-6 text-center text-sm text-neutral-400">Already have an account? <Link to="/login" className="font-semibold text-brand-400 hover:text-brand-300">Sign in</Link></p>
    </AuthShell>
  );
}

export function ForgotPassword() {
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState('');
  const [params] = useSearchParams();
  const { register, handleSubmit } = useForm();
  const [resetForm, setReset] = useState({ password: '' });
  const navigate = useNavigate();

  const request = async (v) => {
    setBusy(true);
    try { await api.post('/auth/forgot-password', v); setSent(true); toast.success('If the email exists, a reset token was sent.'); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  const doReset = async (e) => {
    e.preventDefault();
    try { await api.post('/auth/reset-password', { token, password: resetForm.password }); toast.success('Password updated. Please sign in.'); navigate('/login'); }
    catch (err) { toast.error(errMsg(err)); }
  };

  return (
    <AuthShell title="Reset your password" subtitle="We'll send you a reset token by email.">
      {!sent ? (
        <form onSubmit={handleSubmit(request)} className="space-y-4">
          <Field icon={Mail}><input {...register('email', { required: true })} placeholder="Email address" className="input pl-10" /></Field>
          <button disabled={busy} className="btn-primary w-full py-3">Send reset link</button>
        </form>
      ) : (
        <form onSubmit={doReset} className="space-y-4">
          <div><label className="label">Reset token (from email)</label><input value={token} onChange={(e) => setToken(e.target.value)} className="input" placeholder="Paste the token" /></div>
          <div><label className="label">New password</label><input type="password" value={resetForm.password} onChange={(e) => setReset({ password: e.target.value })} className="input" minLength={8} /></div>
          <button className="btn-primary w-full py-3">Update password</button>
        </form>
      )}
      <p className="mt-6 text-center text-sm"><Link to="/login" className="text-brand-400 hover:text-brand-300">Back to sign in</Link></p>
    </AuthShell>
  );
}
