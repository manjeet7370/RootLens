/**
 * RootLens Express SDK (error-handling middleware).
 *
 *   import { rootlens } from 'rootlens-sdk';
 *   app.use(rootlens({ apiKey: process.env.ROOTLENS_API_KEY }));   // register AFTER your routes
 *
 * Rules: fire-and-forget, never throws, 2-second timeout.
 */
export function rootlens({ apiKey, url = 'http://localhost:5000/api/v1/ingest', environment = process.env.NODE_ENV || 'production', timeoutMs = 2000 }) {
  return function rootlensErrorHandler(err, req, res, next) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);        // timeout guard
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey },
        body: JSON.stringify({
          message: err?.message || String(err),
          stack: err?.stack || '',
          endpoint: `${req.method} ${req.route?.path || req.path}`,
          environment,
        }),
        signal: ctrl.signal,
      })
        .catch(() => {})                                              // fail-safe: never crash the host app
        .finally(() => clearTimeout(timer));                          // fire-and-forget: not awaited
    } catch { /* ignore */ }
    next(err);                                                        // user still gets their normal 500
  };
}
