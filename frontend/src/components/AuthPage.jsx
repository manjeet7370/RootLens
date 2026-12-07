import { useState } from 'react';
import { api, setToken, toast } from '../api.js';
import { Logo } from '../App.jsx';

export default function AuthPage({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === 'register') {
        await api('/auth/register', { method: 'POST', body: form });
        toast('Account created. Signing you in…', 'ok');
      }
      const d = await api('/auth/login', { method: 'POST', body: { email: form.email, password: form.password } });
      setToken(d.accessToken);
      onAuth(d.user);
    } catch (err) {
      toast(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen place-items-center px-5">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center gap-3">
          <Logo size={34} />
          <div>
            <h1 className="text-xl font-semibold text-slate-100">RootLens</h1>
            <p className="text-sm text-slate-400">See the crash. Get the fix from your own docs.</p>
          </div>
        </div>
        <form onSubmit={submit} className="space-y-3 rounded-xl border border-ink-700 bg-ink-900 p-6">
          <h2 className="mb-1 text-base font-medium text-slate-100">{mode === 'login' ? 'Sign in' : 'Create your account'}</h2>
          {mode === 'register' && (
            <input className="input" placeholder="Your name" value={form.name} onChange={set('name')} required autoComplete="name" />
          )}
          <input className="input" type="email" placeholder="Email" value={form.email} onChange={set('email')} required autoComplete="email" />
          <input className="input" type="password" placeholder="Password (8+ characters)" value={form.password} onChange={set('password')} required minLength={8} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
          <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
        </form>
        <p className="mt-4 text-center text-sm text-slate-400">
          {mode === 'login' ? 'New to RootLens?' : 'Already have an account?'}{' '}
          <button className="text-lens-400 hover:underline" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
            {mode === 'login' ? 'Create an account' : 'Sign in'}
          </button>
        </p>
      </div>
    </div>
  );
}
