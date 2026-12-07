import { useEffect, useRef, useState } from 'react';
import { api, toast } from '../api.js';

export default function KnowledgeBase({ project }) {
  const [docs, setDocs] = useState(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const input = useRef();

  const load = () => api(`/projects/${project.id}/docs`).then((d) => setDocs(d.docs)).catch((e) => toast(e.message));
  useEffect(() => { load(); }, [project.id]);

  const upload = async (files) => {
    setBusy(true);
    for (const file of files) {
      try {
        const form = new FormData();
        form.append('file', file);
        const d = await api(`/projects/${project.id}/docs`, { method: 'POST', form });
        toast(`${d.fileName} indexed (${d.chunks} chunks)`, 'ok');
      } catch (e) { toast(`${file.name}: ${e.message}`); }
    }
    setBusy(false);
    load();
  };

  const remove = async (name) => {
    if (!confirm(`Delete ${name} from the knowledge base?`)) return;
    try { await api(`/projects/${project.id}/docs/${encodeURIComponent(name)}`, { method: 'DELETE' }); load(); }
    catch (e) { toast(e.message); }
  };

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); upload([...e.dataTransfer.files]); }}
        className={`rounded-xl border-2 border-dashed p-10 text-center transition-colors ${drag ? 'border-lens-500 bg-lens-500/5' : 'border-ink-600'}`}
      >
        <p className="text-slate-200">{busy ? 'Indexing your docs…' : 'Drop README, runbooks, or troubleshooting guides here'}</p>
        <p className="mt-1 text-sm text-slate-500">Markdown or text files, up to 1 MB. RootLens only cites what you upload.</p>
        <button className="btn btn-primary mt-4" disabled={busy} onClick={() => input.current.click()}>Choose files</button>
        <input ref={input} type="file" accept=".md,.txt" multiple hidden onChange={(e) => { upload([...e.target.files]); e.target.value = ''; }} />
      </div>

      <div className="mt-6 overflow-hidden rounded-xl border border-ink-700">
        {docs === null ? (
          <p className="p-4 text-slate-500">Loading…</p>
        ) : docs.length === 0 ? (
          <p className="p-6 text-center text-slate-500">No docs yet. Without docs, fixes come from the stack trace alone.</p>
        ) : (
          docs.map((d) => (
            <div key={d.fileName} className="flex items-center justify-between border-b border-ink-700 bg-ink-900 px-4 py-3 last:border-0">
              <div><span className="font-mono text-sm text-slate-100">{d.fileName}</span><span className="ml-3 text-sm text-slate-500">{d.chunks} chunks</span></div>
              <button className="text-sm text-red-300 hover:underline" onClick={() => remove(d.fileName)}>Delete</button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
