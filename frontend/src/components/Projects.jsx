import { useEffect, useState } from 'react';
import { api, toast } from '../api.js';

export function KeyModal({ apiKey, onClose }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(apiKey);
    setCopied(true);
  };
  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/60 px-5" role="dialog" aria-modal="true" aria-label="Your API key">
      <div className="w-full max-w-lg rounded-xl border border-ink-600 bg-ink-900 p-6">
        <h2 className="text-lg font-semibold text-slate-100">Copy your API key now</h2>
        <p className="mt-1 text-sm text-amber-300">This key is shown once. RootLens stores only a hash, so it can’t be shown again. If you lose it, rotate the key.</p>
        <pre className="mt-4 overflow-x-auto rounded-md border border-ink-700 bg-ink-950 p-3 font-mono text-sm text-lens-400">{apiKey}</pre>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={copy}>{copied ? 'Copied' : 'Copy API key'}</button>
          <button className="btn btn-primary" onClick={onClose}>I’ve saved it</button>
        </div>
      </div>
    </div>
  );
}

export default function Projects({ onOpen }) {
  const [projects, setProjects] = useState(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [newKey, setNewKey] = useState(null);

  const load = () => api('/projects').then((d) => setProjects(d.projects)).catch((e) => toast(e.message));
  useEffect(() => { load(); }, []);

  const create = async (e) => {
    e.preventDefault();
    try {
      const d = await api('/projects', { method: 'POST', body: { name } });
      setCreating(false); setName(''); setNewKey(d.apiKey);
      load();
    } catch (err) { toast(err.message); }
  };

  return (
    <div>
      {newKey && <KeyModal apiKey={newKey} onClose={() => setNewKey(null)} />}
      <div className="mb-6 flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-100">Projects</h1>
          <p className="text-sm text-slate-400">Each project is one monitored app with its own API key and docs.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setCreating(true)}>New project</button>
      </div>

      {creating && (
        <form onSubmit={create} className="mb-6 flex gap-2 rounded-xl border border-ink-700 bg-ink-900 p-4">
          <input className="input" autoFocus placeholder="Project name, e.g. Payment-Service" value={name} onChange={(e) => setName(e.target.value)} required />
          <button className="btn btn-primary">Create project</button>
          <button type="button" className="btn btn-ghost" onClick={() => setCreating(false)}>Cancel</button>
        </form>
      )}

      {projects === null ? (
        <p className="text-slate-500">Loading projects…</p>
      ) : projects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-ink-600 p-10 text-center">
          <p className="text-slate-300">No projects yet.</p>
          <p className="mt-1 text-sm text-slate-500">Create a project to get an API key for the RootLens SDK.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => (
            <button key={p.id} onClick={() => onOpen(p)} className="rounded-xl border border-ink-700 bg-ink-900 p-5 text-left transition-colors hover:border-lens-600">
              <h3 className="font-medium text-slate-100">{p.name}</h3>
              <div className="mt-5 flex items-baseline gap-2">
                <span className={`text-3xl font-semibold ${p.open_errors ? 'text-amber-300' : 'text-emerald-400'}`}>{p.open_errors}</span>
                <span className="text-sm text-slate-400">open {p.open_errors === 1 ? 'bug' : 'bugs'} · {p.total_groups} total</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
