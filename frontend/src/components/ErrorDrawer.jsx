import { useEffect, useState } from 'react';
import { api, timeAgo, toast } from '../api.js';

export default function ErrorDrawer({ id, onClose, onChange }) {
  const [data, setData] = useState(null);

  const load = () => api(`/errors/${id}`).then(setData).catch((e) => toast(e.message));
  useEffect(() => { load(); }, [id]);
  // Poll while the AI worker is still running
  useEffect(() => {
    if (data?.error.ai_status !== 'PENDING') return;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [data?.error.ai_status]);

  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  const setStatus = async (status) => {
    try { await api(`/errors/${id}/status`, { method: 'PATCH', body: { status } }); toast(status === 'RESOLVED' ? 'Marked as resolved' : `Status set to ${status.toLowerCase()}`, 'ok'); await load(); onChange(); }
    catch (e) { toast(e.message); }
  };
  const reanalyze = async () => {
    try { await api(`/errors/${id}/reanalyze`, { method: 'POST' }); await load(); onChange(); }
    catch (e) { toast(e.message); }
  };

  const g = data?.error;
  const noDoc = g?.cited_source?.startsWith('General Stack Trace');

  return (
    <div className="fixed inset-0 z-30 flex justify-end bg-black/50" onClick={onClose}>
      <aside className="h-full w-full max-w-2xl overflow-y-auto border-l border-ink-600 bg-ink-950 p-6" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Error details">
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="font-mono text-[15px] leading-snug text-slate-100 break-words">{g?.error_message || 'Loading…'}</h2>
          <button onClick={onClose} className="btn btn-ghost !px-2.5 !py-1" aria-label="Close">Close</button>
        </div>
        {g && (
          <>
            <p className="mb-5 text-sm text-slate-400">
              {g.occurrence_count} occurrences · first seen {timeAgo(g.first_seen)} · last seen {timeAgo(g.last_seen)} · status {g.status.toLowerCase()}
            </p>

            <section className="mb-6 rounded-xl border border-lens-600/50 bg-ink-900 p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-medium text-slate-100">Root cause and fix</h3>
                {g.ai_status === 'COMPLETED' && g.cited_source && (
                  <span className={`rounded-full px-2.5 py-0.5 text-xs ${noDoc ? 'bg-amber-400/10 text-amber-300' : 'bg-lens-500/15 text-lens-400'}`}>
                    {noDoc ? 'No matching doc found' : `Source: ${g.cited_source}`}
                  </span>
                )}
              </div>
              {g.ai_status === 'PENDING' && <p className="text-sm text-lens-400">Analyzing this error against your docs…</p>}
              {g.ai_status === 'FAILED' && <p className="text-sm text-red-300">The AI analysis failed after 3 attempts. Try again below.</p>}
              {g.ai_status === 'COMPLETED' && (
                <div className="space-y-4 text-sm leading-relaxed">
                  <div><div className="mb-1 text-slate-400">Root cause</div><p className="whitespace-pre-wrap text-slate-200">{g.ai_root_cause}</p></div>
                  <div><div className="mb-1 text-slate-400">Suggested fix</div><pre className="whitespace-pre-wrap rounded-md bg-ink-950 p-3 font-mono text-[13px] text-slate-200">{g.ai_suggested_fix}</pre></div>
                  <p className="text-xs text-slate-500">Check the cited doc before applying this fix.</p>
                </div>
              )}
            </section>

            <div className="mb-6 flex flex-wrap gap-2">
              {g.status === 'RESOLVED' ? (
                <button className="btn btn-ghost" onClick={() => setStatus('OPEN')}>Reopen</button>
              ) : (
                <button className="btn btn-primary" onClick={() => setStatus('RESOLVED')}>Mark as resolved</button>
              )}
              {g.status !== 'IGNORED' && <button className="btn btn-ghost" onClick={() => setStatus('IGNORED')}>Ignore</button>}
              <button className="btn btn-ghost" onClick={reanalyze} disabled={g.ai_status === 'PENDING'}>Re-run AI analysis</button>
            </div>

            <h3 className="mb-2 font-medium text-slate-100">Recent occurrences</h3>
            <div className="space-y-3">
              {data.events.map((ev, i) => (
                <details key={ev.id} open={i === 0} className="rounded-lg border border-ink-700 bg-ink-900">
                  <summary className="cursor-pointer px-4 py-2.5 text-sm text-slate-300">
                    <span className="font-mono text-[13px]">{ev.endpoint || 'unknown endpoint'}</span>
                    <span className="ml-3 text-slate-500">{ev.environment} · {timeAgo(ev.created_at)}</span>
                  </summary>
                  <pre className="overflow-x-auto border-t border-ink-700 p-4 font-mono text-xs leading-relaxed text-slate-300">{ev.stack_trace}</pre>
                </details>
              ))}
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
