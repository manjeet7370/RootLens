import { useCallback, useEffect, useState } from 'react';
import { api, timeAgo, toast } from '../api.js';
import ErrorDrawer from './ErrorDrawer.jsx';
import KnowledgeBase from './KnowledgeBase.jsx';
import { KeyModal } from './Projects.jsx';

const STATUS_STYLE = {
  OPEN: 'bg-amber-400/10 text-amber-300',
  REGRESSED: 'bg-red-400/10 text-red-300',
  RESOLVED: 'bg-emerald-400/10 text-emerald-300',
  IGNORED: 'bg-slate-400/10 text-slate-400',
};

function Stat({ label, value, hint }) {
  return (
    <div className="rounded-xl border border-ink-700 bg-ink-900 p-4">
      <div className="text-sm text-slate-400">{label}</div>
      <div className="mt-1 text-2xl font-semibold text-slate-100">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-slate-500">{hint}</div>}
    </div>
  );
}

function Spark({ data }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <div className="flex h-10 items-end gap-0.5" aria-label="Errors per hour, last 24 hours">
      {data.length === 0 && <span className="text-xs text-slate-500">No errors in the last 24 hours</span>}
      {data.map((d, i) => (
        <div key={i} title={`${d.count} errors`} className="w-2 rounded-sm bg-lens-500/70" style={{ height: `${Math.max(8, (d.count / max) * 100)}%` }} />
      ))}
    </div>
  );
}

export default function ProjectView({ project, onBack }) {
  const [tab, setTab] = useState('errors');
  const [stats, setStats] = useState(null);
  const [errors, setErrors] = useState([]);
  const [total, setTotal] = useState(0);
  const [filter, setFilter] = useState('ALL');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const [newKey, setNewKey] = useState(null);

  const loadStats = useCallback(() => api(`/projects/${project.id}/stats`).then(setStats).catch(() => {}), [project.id]);
  const loadErrors = useCallback(() => {
    const qs = new URLSearchParams({ page, limit: 20 });
    if (filter !== 'ALL') qs.set('status', filter);
    if (q) qs.set('q', q);
    return api(`/projects/${project.id}/errors?${qs}`).then((d) => { setErrors(d.errors); setTotal(d.total); }).catch((e) => toast(e.message));
  }, [project.id, filter, q, page]);

  useEffect(() => { loadStats(); }, [loadStats]);
  useEffect(() => {
    loadErrors();
    const t = setInterval(() => { loadErrors(); loadStats(); }, 5000); // live feed
    return () => clearInterval(t);
  }, [loadErrors, loadStats]);

  const rotate = async () => {
    if (!confirm('Rotate the API key? The current key stops working immediately.')) return;
    try { setNewKey((await api(`/projects/${project.id}/rotate-key`, { method: 'POST' })).apiKey); } catch (e) { toast(e.message); }
  };

  return (
    <div>
      {newKey && <KeyModal apiKey={newKey} onClose={() => setNewKey(null)} />}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <button onClick={onBack} className="text-sm text-slate-400 hover:text-slate-200">‹ All projects</button>
          <h1 className="text-2xl font-semibold text-slate-100">{project.name}</h1>
        </div>
        <button className="btn btn-ghost" onClick={rotate}>Rotate API key</button>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Errors today" value={stats?.errorsToday ?? '–'} />
        <Stat label="Open bugs" value={stats?.openBugs ?? '–'} />
        <Stat label="Resolved bugs" value={stats?.resolvedBugs ?? '–'} />
        <Stat label="Duplicates absorbed" value={stats ? `${stats.dedupSavings}%` : '–'} hint="Repeat errors that skipped a new AI run" />
        <div className="col-span-2 rounded-xl border border-ink-700 bg-ink-900 p-4 lg:col-span-1">
          <div className="mb-2 text-sm text-slate-400">Last 24 hours</div>
          <Spark data={stats?.hourly || []} />
        </div>
      </div>

      <div className="mb-4 flex gap-1 border-b border-ink-700">
        {[['errors', 'Errors'], ['docs', 'Knowledge base']].map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${tab === k ? 'border-lens-500 text-slate-100' : 'border-transparent text-slate-400 hover:text-slate-200'}`}>{label}</button>
        ))}
      </div>

      {tab === 'docs' ? (
        <KnowledgeBase project={project} />
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-1 rounded-lg bg-ink-900 p-1">
              {[['ALL', 'All'], ['OPEN', 'Open'], ['RESOLVED', 'Resolved']].map(([k, label]) => (
                <button key={k} onClick={() => { setFilter(k); setPage(1); }} className={`rounded-md px-3 py-1.5 text-sm ${filter === k ? 'bg-ink-700 text-slate-100' : 'text-slate-400 hover:text-slate-200'}`}>{label}</button>
              ))}
            </div>
            <input className="input max-w-xs" placeholder="Search error messages" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
          </div>

          <div className="overflow-x-auto rounded-xl border border-ink-700">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-ink-900 text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Error</th>
                  <th className="px-4 py-3 font-medium">Endpoint</th>
                  <th className="px-4 py-3 font-medium">Count</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">AI fix</th>
                  <th className="px-4 py-3 font-medium">Last seen</th>
                </tr>
              </thead>
              <tbody>
                {errors.length === 0 && (
                  <tr><td colSpan="6" className="px-4 py-12 text-center text-slate-500">No errors yet. Add the SDK to your app and trigger a crash — it will appear here within seconds.</td></tr>
                )}
                {errors.map((e) => (
                  <tr key={e.id} onClick={() => setSelected(e.id)} className="cursor-pointer border-t border-ink-700 hover:bg-ink-800/60">
                    <td className="max-w-xs truncate px-4 py-3 font-mono text-[13px] text-slate-100" title={e.error_message}>{e.error_message}</td>
                    <td className="px-4 py-3 font-mono text-[13px] text-slate-400">{e.endpoint || '–'}</td>
                    <td className="px-4 py-3"><span className="rounded-full bg-ink-700 px-2 py-0.5 text-xs">{e.occurrence_count}×</span></td>
                    <td className="px-4 py-3"><span className={`rounded-full px-2 py-0.5 text-xs ${STATUS_STYLE[e.status]}`}>{e.status.toLowerCase()}</span></td>
                    <td className="px-4 py-3 text-xs">
                      {e.ai_status === 'COMPLETED' && <span className="text-emerald-300">Ready</span>}
                      {e.ai_status === 'PENDING' && <span className="text-lens-400">Analyzing…</span>}
                      {e.ai_status === 'FAILED' && <span className="text-red-300">Failed</span>}
                    </td>
                    <td className="px-4 py-3 text-slate-400">{timeAgo(e.last_seen)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {total > 20 && (
            <div className="mt-3 flex items-center justify-between text-sm text-slate-400">
              <span>{total} errors</span>
              <div className="flex gap-2">
                <button className="btn btn-ghost !py-1" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
                <button className="btn btn-ghost !py-1" disabled={page * 20 >= total} onClick={() => setPage(page + 1)}>Next</button>
              </div>
            </div>
          )}
        </>
      )}

      {selected && <ErrorDrawer id={selected} onClose={() => setSelected(null)} onChange={() => { loadErrors(); loadStats(); }} />}
    </div>
  );
}
