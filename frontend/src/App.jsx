import { useEffect, useState } from 'react';
import { api, refresh, setToken, toast } from './api.js';
import AuthPage from './components/AuthPage.jsx';
import Projects from './components/Projects.jsx';
import ProjectView from './components/ProjectView.jsx';

function Toasts() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    const on = (e) => {
      const id = Math.random();
      setItems((x) => [...x, { id, ...e.detail }]);
      setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), 4500);
    };
    window.addEventListener('toast', on);
    return () => window.removeEventListener('toast', on);
  }, []);
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2" role="status" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`rounded-md border px-4 py-2.5 text-sm shadow-lg ${t.kind === 'error' ? 'border-red-500/40 bg-red-950 text-red-200' : 'border-lens-600 bg-ink-800 text-slate-100'}`}>
          {t.message}
        </div>
      ))}
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [project, setProject] = useState(null);

  useEffect(() => {
    refresh().then((u) => { setUser(u); setReady(true); });
    const expired = () => { setUser(null); setProject(null); };
    window.addEventListener('session-expired', expired);
    return () => window.removeEventListener('session-expired', expired);
  }, []);

  const logout = async () => {
    try { await api('/auth/logout', { method: 'POST' }); } catch { /* token may already be expired */ }
    setToken(null); setUser(null); setProject(null);
  };

  if (!ready) return <div className="grid min-h-screen place-items-center text-slate-500">Loading…</div>;

  return (
    <>
      <Toasts />
      {!user ? (
        <AuthPage onAuth={setUser} />
      ) : (
        <div className="min-h-screen">
          <header className="sticky top-0 z-20 border-b border-ink-700 bg-ink-950/90 backdrop-blur">
            <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5">
              <button onClick={() => setProject(null)} className="flex items-center gap-2.5 font-semibold text-slate-100">
                <Logo /> RootLens
              </button>
              <div className="flex items-center gap-4 text-sm text-slate-400">
                <span className="hidden sm:inline">{user.email}</span>
                <button className="btn btn-ghost !py-1.5" onClick={logout}>Sign out</button>
              </div>
            </div>
          </header>
          <main className="mx-auto max-w-6xl px-5 py-8">
            {project ? <ProjectView project={project} onBack={() => setProject(null)} /> : <Projects onOpen={setProject} />}
          </main>
        </div>
      )}
    </>
  );
}

export function Logo({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="10.5" cy="10.5" r="6.5" stroke="#5ad1e6" strokeWidth="2" />
      <path d="M10.5 7v7M10.5 10.5 8 13M10.5 10.5 13 13" stroke="#5ad1e6" strokeWidth="1.5" strokeLinecap="round" />
      <path d="m15.5 15.5 5 5" stroke="#5ad1e6" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
